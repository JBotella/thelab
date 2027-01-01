import { Color, MathUtils, ShaderChunk, ShaderLib } from 'three';
import type { Vec3 } from '@/core/math';
import { lightZones, type LightZone } from '@/entities/simulation';
import {
  ANNEX,
  BUILDING,
  CHEMISTRY,
  DOME,
  FIELDS,
  OBSERVATORY,
  HALF_D,
  HALF_W,
  PHYSICS,
  ROOM,
  ROOM_HEIGHT,
  TUNNEL_HALL,
  UPPER_FLOOR,
  WALL,
} from '@/game/level/dimensions';
import { BARRIERS, SOFT_EDGE } from '@/game/level/walls';
import { UNDERGROUND } from '@/game/level/zones';

/**
 * Luz ambiente por zonas. Three.js la da igual en toda la escena: con una sola, apagar la segunda
 * planta no se notaría desde la nave. Aquí cada punto recibe la de su zona, que se decide en el
 * shader con las mismas reglas que `zoneAt`.
 */

/** Por zona, la luz ambiente y la parte de los reflejos. Un Float32Array lo comparten todos los materiales. */
const values = new Float32Array(lightZones.length * 2);

const openings = BARRIERS.flatMap((barrier) => barrier.openings);
/** De cada hueco, sus bordes. Uno que llega al suelo no tiene borde abajo. */
const holes = new Float32Array(
  openings.flatMap(([[u0, u1], [v0, v1]]) => [u0, u1, v0 === 0 ? -1 : v0, v1]),
);
/** De cada muro, hasta dónde llega; y luego su eje, su sitio y cuáles son sus huecos. */
const walls = new Float32Array(
  BARRIERS.flatMap(({ axis, at, solid: [[u0, u1], [v0, v1]], openings: own }) => {
    const first = own[0] ? openings.indexOf(own[0]) : 0;
    return [u0, u1, v0, v1, axis, at, first, first + own.length];
  }),
);
const shutter = openings.indexOf(BARRIERS.find((barrier) => barrier.shutter)!.openings[0]!);

/** La luz entra por debajo de la persiana. */
export function setDoorLift(lift: number) {
  holes[shutter * 4 + 3] = lift;
}

/** Acerca la luz de una zona a la que le toca. `blend`: 1, de golpe. */
export function setZoneLight(zone: LightZone, ambient: number, mirror: number, blend: number) {
  const at = lightZones.indexOf(zone) * 2;
  values[at] = MathUtils.lerp(values[at]!, ambient, blend);
  values[at + 1] = MathUtils.lerp(values[at + 1]!, mirror, blend);
}

/** Bombillas que alumbran a la vez, y m hasta los que llega cada una. */
export const MOST_BULBS = 16;
const BULB_REACH = 7;
/** De cada una, su sitio y su fuerza, y luego su color. */
const bulbs = new Float32Array(MOST_BULBS * 4);
const bulbColors = new Float32Array(MOST_BULBS * 3);
/** Cuántas tienen un muro a su alcance, que van primero, y cuántas hay. */
const bulbCounts = new Float32Array(2);

const AROUND = [
  [1, 2],
  [0, 2],
  [0, 1],
] as const;

/** Hay algún muro o suelo del edificio que podría taparla. */
const isNearWall = (point: Vec3) =>
  BARRIERS.some(({ axis, at, solid }) => {
    const outside = AROUND[axis].map((side, i) => {
      const [from, to] = solid[i]!;
      return Math.max(from - point[side], 0, point[side] - to);
    });
    return Math.hypot(point[axis] - at, ...outside) < BULB_REACH;
  });

export interface Bulb {
  readonly at: Vec3;
  readonly strength: number;
  readonly color: string;
}

const paint = new Color();

/** Fogonazos de otras piezas: como bombillas, para no cambiar cuántas luces tiene la escena. */
export const flashes = new Map<string, Bulb>();

/** Las que alumbran ahora: como mucho, `MOST_BULBS`. */
export function setBulbs(lamps: readonly Bulb[]) {
  const lit = [...flashes.values(), ...lamps].slice(0, MOST_BULBS);
  const walled = lit.filter(({ at }) => isNearWall(at));
  const open = lit.filter((bulb) => !walled.includes(bulb));
  [...walled, ...open].forEach(({ at, strength, color }, i) => {
    bulbs.set([...at, strength], i * 4);
    paint.set(color).toArray(bulbColors, i * 3);
  });
  bulbCounts.set([walled.length, lit.length]);
}

/** m que entra la luz de la zona diáfana en la segunda planta, que está abierta a ella. */
const SPILL = 2;

const float = (value: number) => value.toFixed(3);
const light = (zone: LightZone) => `zoneLights[ ${lightZones.indexOf(zone)} ]`;
// Los límites van por el medio de los muros y de los suelos: cada cara queda en la zona a la que da.
const half = WALL / 2;
/** m que una sala se mete en sus muros: lo justo para que sus caras sean suyas. */
const INSIDE = WALL / 3;
const EAST = float(HALF_W + half);
const NORTH = float(-HALF_D - half);

// `lightBetween` recorre los muros como datos, en vez de llevarlos escritos uno a uno: así la
// tarjeta gráfica no tarda en compilarlo, que se repite en cada luz.
const DECLARATION = /* glsl */ `
uniform vec2 zoneLights[ ${lightZones.length} ];
uniform vec4 lightWalls[ ${BARRIERS.length * 2} ];
uniform vec4 lightHoles[ ${openings.length} ];
uniform vec4 bulbs[ ${MOST_BULBS} ];
uniform vec3 bulbColors[ ${MOST_BULBS} ];
uniform vec2 bulbCounts[ 1 ];
// La zona diáfana, que no tiene muros dentro. Con sus caras: sus límites están en medio de los muros.
bool isInHall( const in vec3 p ) {
  return p.x > ${float(BUILDING.west - INSIDE)} && p.x < ${float(HALF_W + INSIDE)} && p.z > ${float(-HALF_D - INSIDE)} &&
    p.z < ${float(HALF_D + INSIDE)} && p.y > ${float(-INSIDE)} && p.y < ${float(ROOM.height + INSIDE)};
}
float lightBetween( const in vec3 from, const in vec3 to ) {
  // En el sótano tampoco hay ninguno de los de la lista.
  if ( max( from.y, to.y ) < ${float(UNDERGROUND)} ) return 1.0;
  if ( isInHall( from ) && isInHall( to ) ) return 1.0;
  float share = 1.0;
  for ( int i = 0; i < ${BARRIERS.length}; i ++ ) {
    vec4 wall = lightWalls[ i * 2 + 1 ];
    vec3 axis = vec3( wall.x < 0.5, wall.x > 0.5 && wall.x < 1.5, wall.x > 1.5 );
    float a = dot( from, axis ) - wall.y;
    float b = dot( to, axis ) - wall.y;
    if ( a * b >= 0.0 ) continue;
    vec3 p = mix( from, to, a / ( a - b ) );
    vec2 q = wall.x < 0.5 ? p.yz : ( wall.x < 1.5 ? p.xz : p.xy );
    vec4 solid = lightWalls[ i * 2 ];
    if ( q.x < solid.x || q.x > solid.y || q.y < solid.z || q.y > solid.w ) continue;
    float depth = - 1.0;
    for ( int j = int( wall.z ); j < int( wall.w ); j ++ ) {
      vec4 hole = lightHoles[ j ];
      vec4 inside = vec4( q.x - hole.x, hole.y - q.x, q.y - hole.z, hole.w - q.y );
      depth = max( depth, min( min( inside.x, inside.y ), min( inside.z, inside.w ) ) );
    }
    share *= smoothstep( 0.0, ${float(SOFT_EDGE)}, depth );
    if ( share == 0.0 ) break;
  }
  return share;
}
bool isInDome( const in vec3 p ) {
  vec3 away = p - vec3( ${float(DOME.x)}, ${float(DOME.spring)}, ${float(DOME.z)} );
  away.y = max( away.y, 0.0 );
  return dot( away, away ) < ${float((DOME.radius + DOME.wall / 2) ** 2)};
}
bool isInAnnex( const in vec3 p ) {
  return p.x > ${float(ANNEX.x[0] - half)} && p.x < ${float(ANNEX.x[1] + half)} &&
    p.z > ${float(ANNEX.z[0] - half)} && p.z < ${float(ANNEX.z[1] + half)} &&
    p.y < ${float(ANNEX.height + half)} && p.y > ${float(UNDERGROUND)};
}
bool isInObservatory( const in vec3 p ) {
  if ( p.y < ${float(UNDERGROUND)} ) return false;
  return p.x > ${float(OBSERVATORY.x[0] - half)} && p.x < ${float(OBSERVATORY.x[1] + half)} &&
    p.z > ${float(OBSERVATORY.z[0] - half)} && p.z < ${float(OBSERVATORY.z[1] + half)} &&
    p.y < ${float(OBSERVATORY.height + half)};
}
bool isInTunnelHall( const in vec3 p ) {
  return p.x > ${float(TUNNEL_HALL.x[0] - half)} && p.x < ${float(TUNNEL_HALL.x[1] + half)} &&
    p.z > ${float(TUNNEL_HALL.z[0] - half)} && p.z < ${float(TUNNEL_HALL.z[1] + half)} &&
    p.y < ${float(TUNNEL_HALL.height + half)} && p.y > ${float(UNDERGROUND)};
}
// Como la de zones.ts.
float outbuildingAt( const in vec3 p ) {
  if ( isInAnnex( p ) ) return 1.0;
  if ( isInObservatory( p ) ) return 7.0;
  if ( isInTunnelHall( p ) ) return 8.0;
  if (
    p.y < ${float(UNDERGROUND)} || p.y > ${float(FIELDS.height + half)} ||
    p.z < ${float(FIELDS.z[0] - half)} || p.z > ${float(FIELDS.z[1] + half)}
  ) return 0.0;
  if ( p.x > ${float(FIELDS.hall[0] - half)} && p.x < ${float(FIELDS.hall[1] + half)} ) return 2.0;
  if (
    p.x < ${float(FIELDS.x[0] - half)} || p.x > ${float(FIELDS.x[1] + half)} ||
    p.y > ${float(FIELDS.low + half)}
  ) return 0.0;
  return 3.0 + ( p.x > ${float(FIELDS.hall[1])} ? 2.0 : 0.0 ) + ( p.z > ${float(FIELDS.split)} ? 1.0 : 0.0 );
}
vec2 zoneLightAt( const in vec3 p ) {
  if ( p.y < ${float(UNDERGROUND)} ) return ${light('basement')};
  if ( isInDome( p ) ) return ${light('dome')};
  float building = outbuildingAt( p );
  if ( building == 1.0 ) return ${light('annex')};
  if ( building == 7.0 ) return ${light('observatory')};
  if ( building == 8.0 ) return ${light('tunnel')};
  if ( building == 3.0 || building == 4.0 ) return ${light('darkrooms')};
  if ( building > 0.0 ) return ${light('fields')};
  if (
    p.x < ${float(BUILDING.west - half)} || p.x > ${float(BUILDING.east + half)} ||
    p.z < ${float(BUILDING.north - half)} || p.z > ${float(BUILDING.south + half)} ||
    p.y > ${float(ROOM.height + half)}
  ) return ${light('yard')};
  if ( p.x < ${EAST} && p.z > ${NORTH} ) return ${light('hall')};
  if ( p.y > ${float((ROOM_HEIGHT + UPPER_FLOOR) / 2)} ) {
    float inside = max( p.x - ${EAST}, ${NORTH} - p.z );
    return mix( ${light('hall')}, ${light('upper')}, smoothstep( 0.0, ${float(SPILL)}, inside ) );
  }
  if ( p.z > ${NORTH} ) return ${light('storage')};
  if ( p.x < ${float(CHEMISTRY.x[0] - half)} ) return ${light('electronics')};
  if ( p.x < ${float(PHYSICS.x[0] - half)} ) return ${light('chemistry')};
  return ${light('physics')};
}
`;

type Chunk = 'lights_pars_begin' | 'lights_fragment_begin' | 'lights_fragment_maps';

/** Cambia un trozo del shader de Three.js. Si una versión nueva lo trae distinto, avisa. */
function patch(chunk: Chunk, from: string, to: string) {
  if (!ShaderChunk[chunk].includes(from)) throw new Error(`Three.js ha cambiado: ${chunk}`);
  ShaderChunk[chunk] = ShaderChunk[chunk].replaceAll(from, to);
}

const isPatched = ShaderChunk.lights_pars_begin.includes('zoneLights');
if (!isPatched) {
  patch(
    'lights_pars_begin',
    'uniform vec3 ambientLightColor;',
    `uniform vec3 ambientLightColor;\n${DECLARATION}`,
  );
  patch(
    'lights_fragment_begin',
    'vec3 geometryPosition = - vViewPosition;',
    `vec3 geometryPosition = - vViewPosition;
vec3 zonePoint = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
vec2 zoneLight = zoneLightAt( zonePoint );
// La cúpula y las otras naves quedan fuera del mapa de sombras: ahí el sol no entra.
float building = outbuildingAt( zonePoint );
float zoneSun = isInDome( zonePoint ) || building > 0.0 ? 0.0 : 1.0;`,
  );
  // Ninguna luz atraviesa el edificio: las pequeñas no tienen mapa de sombras. Las que no llegan a un
  // punto no se calculan en él, que son casi todas. Y en un solo bucle: el de Three.js se copia por
  // cada luz, y la tarjeta gráfica tardaba más de un segundo en preparar cada shader.
  const chunk = ShaderChunk.lights_fragment_begin;
  const [start, end] = ['#pragma unroll_loop_start', '#pragma unroll_loop_end'];
  const from = chunk.indexOf(start, chunk.indexOf('PointLight pointLight;'));
  const to = chunk.indexOf(end, from) + end.length;
  if (from < 0 || !chunk.slice(from, to).includes('getPointLightInfo'))
    throw new Error('Three.js ha cambiado: las luces');
  ShaderChunk.lights_fragment_begin = `${chunk.slice(0, from)}for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
    pointLight = pointLights[ i ];
    vec3 away = pointLight.position - geometryPosition;
    if ( pointLight.distance > 0.0 && dot( away, away ) >= pointLight.distance * pointLight.distance ) continue;
    // A una cara que mira hacia otro lado no le da.
    if ( dot( away, geometryNormal ) <= 0.0 ) continue;
    vec3 lampAt = zonePoint + ( vec4( away, 0.0 ) * viewMatrix ).xyz;
    // Los muros de las otras naves no están en la lista: basta con no pasar de una sala a otra.
    if ( outbuildingAt( lampAt ) != building ) continue;
    // Las otras naves tampoco tienen muros dentro.
    float lampShare = building > 0.5 ? 1.0 : lightBetween( zonePoint, lampAt );
    if ( lampShare <= 0.0 ) continue;
    getPointLightInfo( pointLight, geometryPosition, directLight );
    directLight.color *= lampShare;
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  }${chunk.slice(to)}`;
  // Las bombillas van aparte, en bucles que acaban donde acaba la lista: una luz de Three.js se paga
  // en todo lo que se dibuja, esté donde esté. Son dos porque la tarjeta gráfica calcula las dos
  // ramas de un `if`, y mirar los muros es lo más caro.
  const bulbLoop = (from: string, to: string, share: string) => /* glsl */ `
  for ( int i = ${from}; i < ${to}; i ++ ) {
    vec3 away = bulbs[ i ].xyz - zonePoint;
    if ( dot( away, away ) >= ${float(BULB_REACH ** 2)} ) continue;
    directLight.direction = normalize( ( viewMatrix * vec4( away, 0.0 ) ).xyz );
    directLight.color = bulbColors[ i ] * bulbs[ i ].w * ${share}
      * getDistanceAttenuation( length( away ), ${float(BULB_REACH)}, 2.0 );
    directLight.visible = true;
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  }`;
  patch(
    'lights_fragment_begin',
    '#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )',
    `#if defined( RE_Direct )
${bulbLoop('0', 'int( bulbCounts[ 0 ].x )', 'lightBetween( zonePoint, bulbs[ i ].xyz )')}
${bulbLoop('int( bulbCounts[ 0 ].x )', 'int( bulbCounts[ 0 ].y )', '1.0')}
#endif
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )`,
  );
  // Con la calidad baja no tienen mapa de sombras ni los focos ni el sol.
  patch(
    'lights_fragment_begin',
    'getSpotLightInfo( spotLight, geometryPosition, directLight );',
    `getSpotLightInfo( spotLight, geometryPosition, directLight );
    #ifndef USE_SHADOWMAP
      // Sin variables propias: este trozo se repite por cada foco, en el mismo sitio.
      directLight.color *= lightBetween( zonePoint, zonePoint + ( vec4( spotLight.position - geometryPosition, 0.0 ) * viewMatrix ).xyz );
    #endif`,
  );
  patch(
    'lights_fragment_begin',
    'getDirectionalLightInfo( directionalLight, directLight );',
    `getDirectionalLightInfo( directionalLight, directLight );
    directLight.color *= zoneSun;
    #ifndef USE_SHADOWMAP
      directLight.color *= lightBetween( zonePoint, zonePoint + 100.0 * ( vec4( directLight.direction, 0.0 ) * viewMatrix ).xyz );
    #endif`,
  );
  patch(
    'lights_fragment_begin',
    'getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal )',
    'zoneLight.x * getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal )',
  );
  patch('lights_fragment_maps', 'iblIrradiance += getIBL', 'iblIrradiance += zoneLight.y * getIBL');
  patch('lights_fragment_maps', 'radiance += iblRadiance', 'radiance += zoneLight.y * iblRadiance');
  patch(
    'lights_fragment_maps',
    'clearcoatRadiance += getIBL',
    'clearcoatRadiance += zoneLight.y * getIBL',
  );
}
const LIT = ['standard', 'physical', 'lambert', 'phong', 'toon'] as const;
if (!isPatched) {
  // En una arista más fina que un píxel, el punto se calculaba fuera de ella: al otro lado de la
  // pared, con la luz del patio. Con `centroid` cae siempre dentro de la cara.
  const [loose, inside] = ['varying vec3 vViewPosition;', 'centroid varying vec3 vViewPosition;'];
  for (const shader of LIT) {
    const code = ShaderLib[shader]!;
    for (const stage of ['vertexShader', 'fragmentShader'] as const) {
      // Unos la declaran en su código y otros en un trozo que incluyen.
      const parts = `lights_${shader}_pars_fragment` as keyof typeof ShaderChunk;
      const include = `#include <${parts}>`;
      const whole = code[stage].includes(loose)
        ? code[stage]
        : code[stage].replace(include, () => ShaderChunk[parts]);
      if (!whole.includes(loose)) throw new Error(`Three.js ha cambiado: ${shader}`);
      code[stage] = whole.replace(loose, inside);
    }
  }
}
for (const shader of LIT) {
  // Al recargar en desarrollo este módulo se evalúa otra vez, con otros valores.
  const { uniforms } = ShaderLib[shader]!;
  uniforms.zoneLights = { value: values };
  uniforms.lightWalls = { value: walls };
  uniforms.lightHoles = { value: holes };
  uniforms.bulbs = { value: bulbs };
  uniforms.bulbColors = { value: bulbColors };
  uniforms.bulbCounts = { value: bulbCounts };
}
