import { useFrame } from '@react-three/fiber';
import { type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdditiveBlending,
  BackSide,
  type BufferGeometry,
  Color,
  DoubleSide,
  type Group,
  type Mesh,
  type PerspectiveCamera,
  type ShaderMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { scale, type Vec3 } from '@/core/math';
import { getPart } from '@/entities/registry';
import type { EntityId, EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { tablesOf, type Sighting } from '@/systems/astronomy/Orrery';
import { isLightOn, rulesOf } from '@/entities/simulation';
import { DOME } from '@/game/level/dimensions';
import { changeSky, highestMoment, passSky, usePlanetarium } from '@/state/planetariumStore';
import { useWorldStore } from '@/state/worldStore';
import {
  directionOf,
  toEquator,
  eclipticAt,
  horizonAt,
  moonShade,
  planetAt,
  sunAndMoonFrom,
  toRoom,
  type Horizon,
} from '@/systems/astronomy/ephemeris';
import type { Place } from '@/systems/astronomy/cities';
import { angleBetween, coverOf, depthOf, spreadFrom } from '@/systems/astronomy/eclipses';
import { DomeScreen } from './DomeScreen';
import { planetMap } from './planetMaps';
import { MoonDisk, SunDisk, type MoonLook, type SunLook } from './skyDisks';
import { matrixOf } from './GlobeView';
import { useSessionStore } from '@/state/sessionStore';
import { DeepSky } from './DeepSky';
import { TargetMark } from './TargetMark';
import { figuresOf, linesOf, pointsOf, starsOf, useSkyData } from './skyData';
import { lightYears, zoomFor, type SkyData } from '@/systems/astronomy/skyCatalog';
import {
  createLabels,
  moveLabels,
  SHRINK,
  spreadLabels,
  type LabelSet,
  type SkyLabel,
} from './skyLabels';

/** Un poco por dentro de la cúpula, y cada cosa delante de la anterior. */
const SKY = DOME.radius - 0.06;
const STARS = SKY - 0.03;
const DISKS = SKY - 0.2;
const LABELS = SKY - 0.1;
/** m: más lejos no se dibuja ni pasa el tiempo. */
const NEAR = 45;
/** Veces que se amplían el Sol y la Luna, para verles la forma. */
const TIMES = 4;
/** rad: si algo se ve más grande que esto, no hace falta ampliar nada. */
const LARGE = 0.02;
/** s entre una vez y otra que se reparte el sitio de los nombres. */
const ROOM_INTERVAL = 0.15;
/** rad del Sol a lo que está a su lado. */
const BESIDE = 0.12;

/** Magnitud y color con que se ven. Urano y Neptuno, más que de verdad: apenas se encontrarían. */
const PLANETS = [
  { id: 'mercury', name: 'Mercurio', mag: 0, color: '#d9d2c8' },
  { id: 'venus', name: 'Venus', mag: -4, color: '#fff6dc' },
  { id: 'mars', name: 'Marte', mag: 0, color: '#ff9a66' },
  { id: 'jupiter', name: 'Júpiter', mag: -2.4, color: '#ffe9c9' },
  { id: 'saturn', name: 'Saturno', mag: 0.5, color: '#f5dfa6' },
  { id: 'uranus', name: 'Urano', mag: 5.1, color: '#a8e6e8' },
  { id: 'neptune', name: 'Neptuno', mag: 5.3, color: '#7da2ff' },
] as const;

/** Lo que está bajo el horizonte no se proyecta. */
const ABOVE = /* glsl */ `
  varying float height;
  void main() {
    if (height < 0.0) discard;
`;
const PLACE = (radius: number) => /* glsl */ `
    vec3 way = mat3(modelMatrix) * normalize(position);
    height = way.y;
    vec4 center = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vec3 spot = center.xyz + way * ${radius.toFixed(3)};
    // Desde fuera solo se ve lo que cabe por la puerta: lo de arriba asomaría por la cúpula.
    if (way.y > 0.4 && distance(cameraPosition, center.xyz) > ${SKY.toFixed(2)}) height = -1.0;
`;
const POINTS_VERTEX = /* glsl */ `
  attribute float magnitude; attribute vec3 color;
  uniform float ratio;
  varying float height; varying vec3 shade; varying float bright;
  void main() {
    ${PLACE(STARS)}
    shade = color;
    bright = clamp(1.15 - magnitude * 0.13, 0.3, 1.0);
    gl_PointSize = ratio * clamp(7.6 - magnitude * 1.15, 1.7, 11.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(spot, 1.0);
  }
`;
const POINTS_FRAGMENT = /* glsl */ `
  uniform float fade; varying vec3 shade; varying float bright;
  ${ABOVE}
    float away = length(gl_PointCoord - 0.5) * 2.0;
    float glow = smoothstep(1.0, 0.15, away);
    gl_FragColor = vec4(shade * bright * glow * fade * smoothstep(0.0, 0.05, height), 1.0);
    #include <colorspace_fragment>
  }
`;
const LINES_VERTEX = /* glsl */ `
  varying float height;
  void main() {
    ${PLACE(STARS)}
    gl_Position = projectionMatrix * viewMatrix * vec4(spot, 1.0);
  }
`;
const LINES_FRAGMENT = /* glsl */ `
  uniform float fade; uniform vec3 color;
  ${ABOVE}
    gl_FragColor = vec4(color, fade);
    #include <colorspace_fragment>
  }
`;
const LABELS_VERTEX = /* glsl */ `
  attribute vec2 corner; attribute vec2 extra; attribute vec2 nudge; uniform float zoom;
  varying vec2 at; varying float height; varying float shown;
  void main() {
    ${PLACE(LABELS)}
    at = uv;
    shown = nudge.y * (extra.y > 0.0 ? smoothstep(extra.y * 0.88, extra.y, zoom) : 1.0);
    // Al ampliar, la letra crece menos que el cielo: si no, taparía lo que nombra.
    vec2 by = (corner + vec2(0.0, nudge.x)) * pow(zoom, ${SHRINK}) - vec2(0.0, extra.x);
    // Derechos en la pantalla, se mire hacia donde se mire: también en lo alto de la cúpula.
    vec3 side = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    spot += side * by.x + up * by.y;
    // Más cerca, en la misma línea de la vista: son planos, y la cúpula cortaría los anchos. Desde
    // fuera no salen, que se verían a través de ella.
    float isInside = step(distance(cameraPosition, center.xyz), ${SKY.toFixed(2)});
    shown *= isInside;
    gl_Position = projectionMatrix * vec4((viewMatrix * vec4(spot, 1.0)).xyz * 0.92, 1.0);
  }
`;
const LABELS_FRAGMENT = /* glsl */ `
  uniform sampler2D map; uniform float fade; varying vec2 at; varying float shown;
  ${ABOVE}
    if (shown <= 0.0) discard;
    vec4 ink = texture2D(map, at);
    gl_FragColor = vec4(ink.rgb, ink.a * fade * shown);
    #include <colorspace_fragment>
  }
`;
const SKY_VERTEX = /* glsl */ `
  varying vec3 way;
  void main() {
    way = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 sun; uniform float day; uniform float dusk; uniform float lamps; uniform float ring;
  varying vec3 way;
  void main() {
    vec3 at = normalize(way);
    float low = 1.0 - smoothstep(0.0, 0.5, at.y);
    vec3 night = mix(vec3(0.0015, 0.002, 0.006), vec3(0.006, 0.007, 0.014), low);
    vec3 blue = mix(vec3(0.07, 0.21, 0.55), vec3(0.27, 0.43, 0.64), low);
    float near = max(0.0, dot(normalize(vec3(at.x, 0.0, at.z) + 1e-5), normalize(vec3(sun.x, 0.0, sun.z) + 1e-5)));
    vec3 color = mix(night, blue, day) + vec3(0.52, 0.18, 0.045) * dusk * low * (0.15 + near * near);
    // En un eclipse total, fuera de la sombra es de día: el horizonte arde todo alrededor.
    color += vec3(0.5, 0.2, 0.06) * ring * pow(1.0 - clamp(at.y, 0.0, 1.0), 9.0);
    gl_FragColor = vec4(color + vec3(0.16, 0.155, 0.145) * lamps, 1.0);
    #include <colorspace_fragment>
  }
`;
const DISK_VERTEX = /* glsl */ `
  varying vec3 face; varying vec2 at;
  void main() {
    at = uv;
    face = mat3(modelMatrix) * normal;
    vec4 spot = modelMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * spot;
  }
`;
const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

type LabelBoard = RefObject<Set<LabelSet>>;

function Labels({
  labels,
  fade,
  places,
  board,
  order,
}: {
  labels: readonly SkyLabel[];
  fade: () => number;
  /** Donde se apuntan todos, para no pisarse, y en qué orden eligen sitio. */
  board: LabelBoard;
  order: number;
  /** Los que se mueven entre las estrellas. */
  places?: () => readonly Vec3[];
}) {
  const { geometry, texture, halves } = useMemo(() => createLabels(labels), [labels]);
  useEffect(
    () => () => {
      geometry.dispose();
      texture.dispose();
    },
    [geometry, texture],
  );
  const mesh = useRef<Mesh>(null);
  const seen = useRef(fade);
  useEffect(() => {
    seen.current = fade;
  }, [fade]);
  useEffect(() => {
    const sets = board.current;
    if (!mesh.current) return;
    const own = { labels, halves, mesh: mesh.current, fade: () => seen.current(), order };
    sets.add(own);
    return () => void sets.delete(own);
  }, [board, labels, halves, order]);
  const uniforms = useMemo(
    () => ({ map: { value: texture }, fade: { value: 1 }, zoom: { value: 1 } }),
    [texture],
  );
  useFrame(() => {
    const drawn = mesh.current;
    if (!drawn) return;
    const own = (drawn.material as ShaderMaterial).uniforms;
    own.fade!.value = fade();
    own.zoom!.value = useSessionStore.getState().zoom;
    if (places) moveLabels(drawn.geometry, places());
  });
  return (
    <mesh ref={mesh} geometry={geometry} frustumCulled={false} renderOrder={4}>
      <shaderMaterial
        key={texture.uuid}
        vertexShader={LABELS_VERTEX}
        fragmentShader={LABELS_FRAGMENT}
        uniforms={uniforms}
        side={DoubleSide}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}

function Points({ geometry, fade }: { geometry: BufferGeometry; fade: () => number }) {
  const material = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ fade: { value: 1 }, ratio: { value: 1 } }), []);
  useFrame(({ gl }) => {
    const { current } = material;
    if (!current) return;
    current.uniforms.fade!.value = fade();
    current.uniforms.ratio!.value = gl.getPixelRatio();
  });
  return (
    <points geometry={geometry} frustumCulled={false} renderOrder={2}>
      <shaderMaterial
        ref={material}
        vertexShader={POINTS_VERTEX}
        fragmentShader={POINTS_FRAGMENT}
        uniforms={uniforms}
        blending={AdditiveBlending}
        transparent
        depthWrite={false}
      />
    </points>
  );
}

function Lines({
  geometry,
  color,
  fade,
}: {
  geometry: BufferGeometry;
  color: string;
  fade: () => number;
}) {
  const material = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({ fade: { value: 1 }, color: { value: new Color(color) } }),
    [color],
  );
  useFrame(() => {
    if (material.current) material.current.uniforms.fade!.value = fade();
  });
  return (
    <lineSegments geometry={geometry} frustumCulled={false} renderOrder={1}>
      <shaderMaterial
        ref={material}
        vertexShader={LINES_VERTEX}
        fragmentShader={LINES_FRAGMENT}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </lineSegments>
  );
}

const CARDINALS: readonly SkyLabel[] = (
  [
    ['NORTE', 0, -1],
    ['ESTE', 1, 0],
    ['SUR', 0, 1],
    ['OESTE', -1, 0],
  ] as const
).map(([text, x, z]) => ({
  text,
  at: [x, 0.05, z],
  color: '#ff9a3c',
  size: 0.24,
  drop: -0.05,
}));

const WANDERERS: readonly SkyLabel[] = [
  ...PLANETS.map(({ name, mag }) => ({ name, clear: 0, tier: mag > 5 ? 2 : 0 })),
  { name: 'Luna', clear: 0.1, tier: 0 },
  { name: 'Sol', clear: 0.1, tier: 0 },
].map(({ name, clear, tier }) => ({
  text: name,
  at: [1, 0, 0],
  color: '#ffd38a',
  size: 0.12,
  drop: 0.14,
  // Por encima del Sol y de la Luna, que tapan más.
  shifts: clear > 0 ? [0.5, -0.16, -0.32] : [0.28, -0.16, 0.44],
  clear,
  tier,
}));

const VISITOR_FRAGMENT = /* glsl */ `
  uniform vec3 sun; uniform vec3 color; uniform float own; varying vec3 face; varying vec2 at;
  uniform sampler2D map; uniform float mapped;
  uniform vec3 offset; uniform float umbra; uniform float penumbra; uniform vec3 sky;
  void main() {
    float lit = max(own, smoothstep(-0.03, 0.1, dot(normalize(face), sun)));
    vec3 light = vec3(1.0);
    if (penumbra > 0.0) {
      vec3 spot = offset + normalize(face);
      float d = length(spot - sun * dot(spot, sun));
      float part = clamp((d - umbra) / max(penumbra - umbra, 1e-4), 0.0, 1.0);
      light = mix(vec3(0.42, 0.1, 0.035), vec3(1.0), part);
    }
    vec3 ground = mapped > 0.5 ? texture2D(map, at).rgb * 1.2 : color;
    gl_FragColor = vec4(ground * light * lit + sky, 1.0);
    #include <colorspace_fragment>
  }
`;
/** m del radio de lo que, a su tamaño, no se distinguiría. */
const SMALLEST = 0.018;

/** Lo que se ve desde un astro de la mesa, en la sala. */
interface Visitor extends Sighting {
  readonly roomWay: Vec3;
  readonly roomSun: Vec3;
  readonly roomShade: Vec3;
}

/** Un astro de la mesa visto desde otro, a su tamaño aparente y con su fase. */
function VisitorDisk({
  entity,
  seen,
  day,
}: {
  entity: EntityRecord;
  seen: () => readonly Visitor[];
  /** De 0 a 1, lo claro que está el cielo: de día, su parte oscura es azul. */
  day: () => number;
}) {
  const mesh = useRef<Mesh>(null);
  const uniforms = useMemo(() => {
    const model = getPart(entity.type).celestial!(entity.params);
    const color = new Color('#fff1c4');
    const map = model.kind === 'star' ? undefined : model.look.map;
    if (model.kind !== 'star') color.setRGB(...model.look.colors[1], SRGBColorSpace);
    return {
      sun: { value: new Vector3() },
      color: { value: color },
      own: { value: model.kind === 'star' ? 1 : 0 },
      map: { value: map ? planetMap(map) : null },
      mapped: { value: map ? 1 : 0 },
      offset: { value: new Vector3() },
      umbra: { value: 0 },
      penumbra: { value: 0 },
      sky: { value: new Color(0.004, 0.005, 0.01) },
    };
  }, [entity]);
  useFrame(() => {
    const { current } = mesh;
    const order = seen().findIndex(({ id }) => id === entity.id);
    const visitor = seen()[order];
    if (!current) return;
    current.visible = visitor !== undefined && visitor.roomWay[1] > -visitor.size;
    if (!visitor) return;
    // Cabe entero en la cúpula, y lo que está más cerca tapa a lo que está más lejos.
    const reach = DISKS - order * 0.03;
    const sine = Math.sin(visitor.size);
    const radius = Math.max(SMALLEST, (reach * sine) / (1 + sine));
    current.scale.setScalar(radius);
    current.position.set(...scale(visitor.roomWay, reach - radius));
    const { sun, offset, umbra, penumbra, sky } = (current.material as ShaderMaterial).uniforms;
    (sky!.value as Color).set(0.004 + 0.07 * day(), 0.005 + 0.21 * day(), 0.01 + 0.55 * day());
    (sun!.value as Vector3).set(...visitor.roomSun);
    (offset!.value as Vector3).set(...visitor.roomShade);
    umbra!.value = visitor.shade?.umbra ?? 0;
    penumbra!.value = visitor.shade?.penumbra ?? 0;
  });
  return (
    <mesh ref={mesh} renderOrder={3}>
      <sphereGeometry args={[1, 48, 32]} />
      <shaderMaterial
        vertexShader={DISK_VERTEX}
        fragmentShader={VISITOR_FRAGMENT}
        uniforms={uniforms}
      />
    </mesh>
  );
}

/** Los demás astros de la mesa, vistos desde uno de ellos. */
function Visitors({
  entities,
  seen,
  day,
  withNames,
  board,
}: {
  entities: readonly EntityRecord[];
  seen: () => readonly Visitor[];
  day: () => number;
  withNames: boolean;
  board: LabelBoard;
}) {
  const labels = useMemo<readonly SkyLabel[]>(
    () =>
      entities.map(({ name }) => ({
        text: name,
        at: [1, 0, 0],
        color: '#ffd38a',
        size: 0.12,
        drop: 0.16,
      })),
    [entities],
  );
  const places = () =>
    entities.map(
      ({ id }): Vec3 => seen().find((visitor) => visitor.id === id)?.roomWay ?? [0, -1, 0],
    );
  return (
    <>
      {entities.map((entity) => (
        <VisitorDisk key={entity.id} entity={entity} seen={seen} day={day} />
      ))}
      {withNames && labels.length > 0 && (
        <Labels labels={labels} fade={() => 1} places={places} board={board} order={1} />
      )}
    </>
  );
}

/** Lo que cambia con la hora, calculado una vez por fotograma. */
function skyAt(days: number, place: Place) {
  const horizon = horizonAt(days, place.latitude, place.longitude);
  const { sun, moon } = sunAndMoonFrom(days, place);
  const share = coverOf(sun.size, moon.size, angleBetween(sun.way, moon.way));
  const shade = moonShade(days);
  // Se amplían los dos, y lo que los separa: así se tocan cuando se tocan de verdad.
  const drawnMoon = spreadFrom(sun.way, moon.way, TIMES);
  const pole = toRoom([0, 0, 1], horizon);
  const [roomSun, roomMoon] = [toRoom(sun.way, horizon), toRoom(drawnMoon, horizon)];
  const sunLook: SunLook = {
    way: roomSun,
    size: sun.size * TIMES,
    pole,
    cover: { way: roomMoon, ratio: moon.size / sun.size, share },
  };
  const moonLook: MoonLook = {
    way: roomMoon,
    size: moon.size * TIMES,
    pole,
    sun: roomSun,
    shade: shade && { ...shade, offset: toRoom(shade.offset, horizon) },
    depth: shade ? depthOf(shade) : 0,
  };
  return { horizon, pole, sun: sun.way, moon: drawnMoon, roomSun, sunLook, moonLook, share };
}

/** Dónde van los nombres. En un eclipse de Sol, los de al lado se quitan de en medio. */
function namesAt(
  { sun, moon, share, horizon }: ReturnType<typeof skyAt>,
  planets: readonly Vec3[],
) {
  const all = [...planets, moon, sun];
  if (share === 0) return all;
  const hidden = scale(horizon.zenith, -1);
  return all.map((way) => (angleBetween(way, sun) < BESIDE ? hidden : way));
}

/** Lo que se ve desde un astro de la mesa: los demás, y la estrella que los alumbra. */
function visitorsFrom(sights: readonly Sighting[], horizon: Horizon) {
  const star = sights.filter(({ isStar }) => isStar).sort((a, b) => b.size - a.size)[0];
  const largest = Math.max(...sights.map(({ size }) => size));
  const times = largest > LARGE ? 1 : TIMES;
  const visitors = sights
    .filter((sight) => sight !== star)
    .map((sight): Visitor => {
      const way = star ? spreadFrom(star.way, sight.way, times) : sight.way;
      return {
        ...sight,
        size: sight.size * times,
        roomWay: toRoom(toEquator(way), horizon),
        roomSun: toRoom(toEquator(sight.sun), horizon),
        roomShade: sight.shade ? toRoom(toEquator(sight.shade.offset), horizon) : [0, 0, 0],
      };
    });
  if (!star) return { visitors, sunLook: null, star: null, share: 0 };
  // De lo que se pone delante, lo que más tapa.
  let cover: SunLook['cover'] = null;
  sights.forEach((sight) => {
    if (sight === star) return;
    const share = coverOf(star.size, sight.size, angleBetween(star.way, sight.way));
    if (share <= (cover?.share ?? 0)) return;
    const { roomWay } = visitors.find(({ id }) => id === sight.id)!;
    cover = { way: roomWay, ratio: sight.size / star.size, share };
  });
  const sunLook: SunLook = {
    way: toRoom(toEquator(star.way), horizon),
    size: star.size * times,
    pole: toRoom([0, 0, 1], horizon),
    cover,
  };
  return { visitors, sunLook, star: star.id, share: (cover as SunLook['cover'])?.share ?? 0 };
}

function Projection({ data, runtime }: { data: SkyData; runtime: GameRuntime }) {
  const stars = useMemo(() => pointsOf(starsOf(data)), [data]);
  const figures = useMemo(() => figuresOf(data), [data]);
  const ecliptic = useMemo(
    () => linesOf([Array.from({ length: 181 }, (_, i) => eclipticAt(i * 2))]),
    [],
  );
  const wanderers = useMemo(
    () =>
      pointsOf(PLANETS.map(({ mag, color }) => ({ at: [1, 0, 0], mag, color: new Color(color) }))),
    [],
  );
  useEffect(
    () => () => [stars, figures, ecliptic, wanderers].forEach((geometry) => geometry.dispose()),
    [stars, figures, ecliptic, wanderers],
  );
  const names = useMemo<readonly SkyLabel[]>(
    () => [
      // Por orden: cuando no caben todos, faltan los últimos.
      ...data.named.map(([text, ascension, declination]) => ({
        text,
        at: directionOf(ascension, declination),
        color: '#e9eef5',
        size: 0.1,
        drop: 0.12,
        shifts: [0.24],
      })),
      ...data.figures.map(({ name, at, rank }) => ({
        text: name.toUpperCase(),
        at: directionOf(...at),
        color: '#7fa8d8',
        size: rank === 1 ? 0.13 : 0.085,
        drop: 0,
        // Son de toda la figura: pueden irse un poco más lejos.
        shifts: [0.2, -0.2, 0.4, -0.4, 0.6, -0.6],
      })),
      ...data.more.map(([text, ascension, declination, mag]) => ({
        text,
        at: directionOf(ascension, declination),
        color: '#c3ccd8',
        size: 0.085,
        drop: 0.1,
        shifts: [0.2],
        tier: zoomFor(mag),
      })),
      ...data.deep.map(([name, ascension, declination, mag, , , wide, far]) => ({
        text: `${name} · ${lightYears(far)}`,
        at: directionOf(ascension, declination),
        color: '#d9b8ff',
        size: 0.085,
        drop: 0.1,
        clear: (wide / 120) * (Math.PI / 180) * STARS,
        tier: zoomFor(mag),
      })),
    ],
    [data],
  );

  const shown = usePlanetarium();
  const now = useRef(skyAt(shown.days, shown.place));
  const planetWays = useRef<readonly Vec3[]>([]);
  const sunLook = useRef<SunLook | null>(null);
  /** Cuánto aire alumbra el Sol. */
  const glow = useRef(0);
  const daylight = useRef(0);
  const board = useRef(new Set<LabelSet>());
  const sinceRoom = useRef(0);
  useFrame(({ camera }, delta) => {
    sinceRoom.current += delta;
    if (sinceRoom.current < ROOM_INTERVAL) return;
    sinceRoom.current = 0;
    const { zoom } = useSessionStore.getState();
    spreadLabels(board.current, camera as PerspectiveCamera, zoom, LABELS);
  });
  const [star, setStar] = useState<EntityId | null>(null);
  const turning = useRef<Group>(null);
  const planets = useRef<Group>(null);
  const disks = useRef<Group>(null);
  const backdrop = useRef<ShaderMaterial>(null);
  /** Cuánto se ven las estrellas: de día, o con las luces dadas, casi nada. */
  const seen = useRef(1);
  const visitors = useRef<readonly Visitor[]>([]);
  /** Desde dónde se miraba: al cambiar, se busca la hora en que se ve lo más grande. */
  const settled = useRef<EntityId | null>(null);
  const entities = useWorldStore(({ world }) => world.entities);
  const others = useMemo(() => {
    const pieces = Object.values(entities);
    const tables = tablesOf(pieces);
    const own = shown.from && tables.get(shown.from);
    return own ? pieces.filter(({ id }) => id !== shown.from && tables.get(id) === own) : [];
  }, [entities, shown.from]);
  const lampsOn = useWorldStore(({ world }) =>
    isLightOn(rulesOf(world.simulation).lights, 'dome', false),
  );

  const backdropUniforms = useMemo(
    () => ({
      sun: { value: new Vector3() },
      day: { value: 0 },
      dusk: { value: 0 },
      ring: { value: 0 },
      lamps: { value: 0 },
    }),
    [],
  );
  useFrame(({ camera }, delta) => {
    // Desde fuera asomarían por la cúpula: son planos, y más anchos que el hueco que hay detrás.
    if (disks.current) {
      const { x, y, z } = camera.position;
      disks.current.visible = Math.hypot(x - DOME.x, y - DOME.spring, z - DOME.z) < SKY;
    }
    passSky(Math.min(delta, 0.1), now.current.share > 0.985);
    const { from, place, air } = usePlanetarium.getState();
    const sights = from ? runtime.skyFrom(from, true) : null;
    // Se ha parado la mesa, o el astro ya no está.
    if (from && !sights) changeSky({ from: null });
    if (settled.current !== from) {
      if (settled.current) runtime.skyFrom(settled.current);
      settled.current = from;
      const largest = [...(sights ?? [])].sort((a, b) => b.size - a.size)[0];
      const { days } = usePlanetarium.getState();
      if (largest) changeSky({ days: highestMoment(toEquator(largest.way), days, place) });
    }
    const { days } = usePlanetarium.getState();
    now.current = skyAt(days, place);
    planetWays.current = PLANETS.map(({ id }) => planetAt(id, days));
    const { horizon } = now.current;
    let { roomSun, share } = now.current;
    sunLook.current = now.current.sunLook;
    visitors.current = [];
    // Solo un planeta como la Tierra tiene un cielo azul.
    const host = from ? useWorldStore.getState().world.entities[from] : undefined;
    const isEarthlike = host?.type === 'astronomy.planet' && host.params.look === 0;
    if (sights) {
      const seenFrom = visitorsFrom(sights, horizon);
      visitors.current = seenFrom.visitors;
      sunLook.current = seenFrom.sunLook;
      share = seenFrom.share;
      if (seenFrom.sunLook) roomSun = seenFrom.sunLook.way;
      if (seenFrom.star !== star) setStar(seenFrom.star);
    }
    const hasAir = air && (!sights || (isEarthlike && sunLook.current !== null));
    turning.current?.matrix.copy(matrixOf(horizon));
    turning.current?.updateMatrixWorld(true);
    const wandering = planets.current?.children[0] as Mesh | undefined;
    const position = wandering?.geometry.getAttribute('position');
    if (position) {
      planetWays.current.forEach((at, i) => position.setXYZ(i, ...at));
      position.needsUpdate = true;
    }
    // La primera claridad, con el Sol 18° por debajo del horizonte.
    const clear = hasAir ? smooth(-0.2, 0.12, roomSun[1]) : 0;
    // El ojo se acostumbra: con la mitad del Sol tapada apenas se nota. Del todo, es de noche.
    const light = roomSun[1] > -0.02 ? 0.035 + 0.965 * (1 - share) ** 0.42 : 1;
    const day = clear * light;
    glow.current = hasAir ? 1 : 0;
    daylight.current = day;
    const total = roomSun[1] > -0.02 && hasAir ? smooth(0.97, 1, share) : 0;
    const dusk = hasAir
      ? smooth(-0.28, -0.02, roomSun[1]) * (1 - smooth(0.03, 0.3, roomSun[1])) * light
      : 0;
    const { current } = backdrop;
    if (current) {
      const { uniforms } = current;
      (uniforms.sun!.value as Vector3).set(...roomSun);
      uniforms.day!.value = day;
      uniforms.dusk!.value = dusk;
      uniforms.ring!.value = total;
      uniforms.lamps!.value += ((lampsOn ? 1 : 0) - uniforms.lamps!.value) * Math.min(1, delta * 4);
      // En un eclipse solo da tiempo a ver las más brillantes.
      seen.current =
        (1 - smooth(0.02, 0.4, day)) * (1 - 0.7 * total) * (1 - 0.8 * uniforms.lamps!.value);
    }
  });

  const starFade = () => seen.current;
  const alwaysSeen = () => 1;
  return (
    <group position={[DOME.x, DOME.spring, DOME.z]}>
      <mesh>
        <sphereGeometry args={[SKY, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <shaderMaterial
          ref={backdrop}
          vertexShader={SKY_VERTEX}
          fragmentShader={SKY_FRAGMENT}
          uniforms={backdropUniforms}
          side={BackSide}
        />
      </mesh>
      <group ref={turning} matrixAutoUpdate={false}>
        <Points geometry={stars} fade={starFade} />
        <DeepSky deep={data.deep} radius={STARS} fade={starFade} />
        <group ref={planets} visible={!shown.from}>
          <Points geometry={wanderers} fade={starFade} />
        </group>
        {shown.figures && (
          <Lines geometry={figures} color="#3d6ea8" fade={() => seen.current * 0.6} />
        )}
        {shown.ecliptic && <Lines geometry={ecliptic} color="#ffb347" fade={() => 0.75} />}
        {shown.names && <Labels labels={names} fade={starFade} board={board} order={2} />}
        {shown.names && !shown.from && (
          <Labels
            labels={WANDERERS}
            fade={alwaysSeen}
            board={board}
            order={1}
            places={() => namesAt(now.current, planetWays.current)}
          />
        )}
      </group>
      <Labels labels={CARDINALS} fade={alwaysSeen} board={board} order={0} />
      <group ref={disks}>
        {shown.target && <TargetMark body={shown.target} far={DISKS - 0.08} />}
        <SunDisk look={() => sunLook.current} far={DISKS} air={() => glow.current} />
        {shown.from ? (
          <Visitors
            entities={others.filter(({ id }) => id !== star)}
            seen={() => visitors.current}
            day={() => daylight.current}
            withNames={shown.names}
            board={board}
          />
        ) : (
          <MoonDisk look={() => now.current.moonLook} far={DISKS - 0.02} />
        )}
      </group>
    </group>
  );
}

/** El cielo de la cúpula. El catálogo se carga al acercarse. */
export function DomeView({ runtime }: { runtime: GameRuntime }) {
  const [isNear, setNear] = useState(false);
  const data = useSkyData(isNear);
  useFrame(({ camera }) => {
    const near = Math.hypot(camera.position.x - DOME.x, camera.position.z - DOME.z) < NEAR;
    if (near !== isNear) setNear(near);
  });
  if (!isNear) return null;
  return (
    <>
      <DomeScreen />
      {data && <Projection data={data} runtime={runtime} />}
    </>
  );
}
