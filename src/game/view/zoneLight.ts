import { MathUtils, ShaderChunk, ShaderLib } from 'three';
import { lightZones, type LightZone } from '@/entities/simulation';
import {
  BUILDING,
  CHEMISTRY,
  DOME,
  HALF_D,
  HALF_W,
  PHYSICS,
  ROOM,
  ROOM_HEIGHT,
  UPPER_FLOOR,
  WALL,
} from '@/game/level/dimensions';

/**
 * Luz ambiente por zonas. Three.js la da igual en toda la escena: con una sola, apagar la segunda
 * planta no se notaría desde la nave. Aquí cada punto recibe la de su zona, que se decide en el
 * shader con las mismas reglas que `zoneAt`.
 */

/** Por zona, la luz ambiente y la parte de los reflejos. Un Float32Array lo comparten todos los materiales. */
const values = new Float32Array(lightZones.length * 2);

/** Acerca la luz de una zona a la que le toca. `blend`: 1, de golpe. */
export function setZoneLight(zone: LightZone, ambient: number, mirror: number, blend: number) {
  const at = lightZones.indexOf(zone) * 2;
  values[at] = MathUtils.lerp(values[at]!, ambient, blend);
  values[at + 1] = MathUtils.lerp(values[at + 1]!, mirror, blend);
}

/** m que entra la luz de la zona diáfana en la segunda planta, que está abierta a ella. */
const SPILL = 2;

const float = (value: number) => value.toFixed(3);
const light = (zone: LightZone) => `zoneLights[ ${lightZones.indexOf(zone)} ]`;
// Los límites van por el medio de los muros y de los suelos: cada cara queda en la zona a la que da.
const half = WALL / 2;
const EAST = float(HALF_W + half);
const NORTH = float(-HALF_D - half);

const DECLARATION = /* glsl */ `
uniform vec2 zoneLights[ ${lightZones.length} ];
bool isInDome( const in vec3 p ) {
  vec3 away = p - vec3( ${float(DOME.x)}, ${float(DOME.spring)}, ${float(DOME.z)} );
  away.y = max( away.y, 0.0 );
  return dot( away, away ) < ${float((DOME.radius + DOME.wall / 2) ** 2)};
}
vec2 zoneLightAt( const in vec3 p ) {
  if ( isInDome( p ) ) return ${light('dome')};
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
// La cúpula queda fuera del mapa de sombras y no tiene ventanas: ahí el sol no entra.
float zoneSun = isInDome( zonePoint ) ? 0.0 : 1.0;`,
  );
  patch(
    'lights_fragment_begin',
    'getDirectionalLightInfo( directionalLight, directLight );',
    'getDirectionalLightInfo( directionalLight, directLight );\ndirectLight.color *= zoneSun;',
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
for (const shader of ['standard', 'physical', 'lambert', 'phong', 'toon'] as const) {
  // Al recargar en desarrollo este módulo se evalúa otra vez, con otros valores.
  ShaderLib[shader]!.uniforms.zoneLights = { value: values };
}
