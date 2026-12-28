import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdditiveBlending,
  BackSide,
  type BufferGeometry,
  Color,
  DoubleSide,
  type Group,
  type Mesh,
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
  moonAt,
  planetAt,
  sunAt,
  toRoom,
} from '@/systems/astronomy/ephemeris';
import { matrixOf } from './GlobeView';
import { figuresOf, linesOf, pointsOf, starsOf, useSkyData, type SkyData } from './skyData';
import { createLabels, moveLabels, type SkyLabel } from './skyLabels';

/** Un poco por dentro de la cúpula, y cada cosa delante de la anterior. */
const SKY = DOME.radius - 0.06;
const STARS = SKY - 0.03;
const DISKS = SKY - 0.2;
const LABELS = SKY - 0.1;
/** m: más lejos no se dibuja ni pasa el tiempo. */
const NEAR = 45;
/** m del radio de la Luna y del Sol: cuatro veces más de lo que les toca, para verles la forma. */
const DISK = 0.105;

/** Magnitud y color con que se ven a simple vista. */
const PLANETS = [
  { id: 'mercury', name: 'Mercurio', mag: 0, color: '#d9d2c8' },
  { id: 'venus', name: 'Venus', mag: -4, color: '#fff6dc' },
  { id: 'mars', name: 'Marte', mag: 0, color: '#ff9a66' },
  { id: 'jupiter', name: 'Júpiter', mag: -2.4, color: '#ffe9c9' },
  { id: 'saturn', name: 'Saturno', mag: 0.5, color: '#f5dfa6' },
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
  attribute vec2 corner; varying vec2 at; varying float height;
  void main() {
    ${PLACE(LABELS)}
    at = uv;
    // De cara al centro y derechos, gire como gire el cielo.
    vec3 side = normalize(cross(way, vec3(0.0, 1.0, 0.0)) + vec3(1e-5, 0.0, 0.0));
    spot += side * corner.x + cross(side, way) * corner.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(spot, 1.0);
  }
`;
const LABELS_FRAGMENT = /* glsl */ `
  uniform sampler2D map; uniform float fade; varying vec2 at;
  ${ABOVE}
    vec4 ink = texture2D(map, at);
    gl_FragColor = vec4(ink.rgb, ink.a * fade);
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
  uniform vec3 sun; uniform float day; uniform float dusk; uniform float lamps;
  varying vec3 way;
  void main() {
    vec3 at = normalize(way);
    float low = 1.0 - smoothstep(0.0, 0.5, at.y);
    vec3 night = mix(vec3(0.0015, 0.002, 0.006), vec3(0.006, 0.007, 0.014), low);
    vec3 blue = mix(vec3(0.07, 0.21, 0.55), vec3(0.42, 0.6, 0.8), low);
    float near = max(0.0, dot(normalize(vec3(at.x, 0.0, at.z) + 1e-5), normalize(vec3(sun.x, 0.0, sun.z) + 1e-5)));
    vec3 color = mix(night, blue, day) + vec3(0.75, 0.26, 0.07) * dusk * low * (0.15 + near * near);
    gl_FragColor = vec4(color + vec3(0.16, 0.155, 0.145) * lamps, 1.0);
    #include <colorspace_fragment>
  }
`;
const DISK_VERTEX = /* glsl */ `
  varying vec3 face;
  void main() {
    face = mat3(modelMatrix) * normal;
    vec4 spot = modelMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * spot;
  }
`;
const DISK_FRAGMENT = /* glsl */ `
  uniform vec3 sun; uniform vec3 color; uniform float own; varying vec3 face;
  void main() {
    float lit = max(own, smoothstep(-0.05, 0.12, dot(normalize(face), sun)));
    gl_FragColor = vec4(color * lit, 1.0);
    #include <colorspace_fragment>
  }
`;

const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

function Labels({
  labels,
  fade,
  places,
}: {
  labels: readonly SkyLabel[];
  fade: () => number;
  /** Los que se mueven entre las estrellas. */
  places?: () => readonly Vec3[];
}) {
  const { geometry, texture } = useMemo(() => createLabels(labels), [labels]);
  useEffect(
    () => () => {
      geometry.dispose();
      texture.dispose();
    },
    [geometry, texture],
  );
  const mesh = useRef<Mesh>(null);
  const uniforms = useMemo(() => ({ map: { value: texture }, fade: { value: 1 } }), [texture]);
  useFrame(() => {
    const drawn = mesh.current;
    if (!drawn) return;
    (drawn.material as ShaderMaterial).uniforms.fade!.value = fade();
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

/** El Sol o la Luna, en la sala: la Luna, con la cara que mira al Sol iluminada. */
function Disk({
  color,
  glows,
  at,
  sun,
}: {
  color: string;
  glows: boolean;
  at: () => Vec3;
  sun: () => Vec3;
}) {
  const mesh = useRef<Mesh>(null);
  const uniforms = useMemo(
    () => ({
      sun: { value: new Vector3() },
      color: { value: new Color(color) },
      own: { value: glows ? 1 : 0 },
    }),
    [color, glows],
  );
  useFrame(() => {
    const { current } = mesh;
    if (!current) return;
    const way = at();
    current.visible = way[1] > 0;
    current.position.set(...scale(way, DISKS));
    ((current.material as ShaderMaterial).uniforms.sun!.value as Vector3).set(...sun());
  });
  return (
    <mesh ref={mesh} renderOrder={3}>
      <sphereGeometry args={[DISK, 32, 24]} />
      <shaderMaterial
        vertexShader={DISK_VERTEX}
        fragmentShader={DISK_FRAGMENT}
        uniforms={uniforms}
        // La parte oscura de la Luna es del color del cielo que tiene delante.
        blending={AdditiveBlending}
        transparent
        depthWrite={false}
      />
    </mesh>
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
  ...PLANETS.map(({ name }) => ({ name, drop: 0.14 })),
  { name: 'Luna', drop: 0.24 },
  { name: 'Sol', drop: 0.24 },
].map(({ name, drop }) => ({ text: name, at: [1, 0, 0], color: '#ffd38a', size: 0.12, drop }));

const VISITOR_FRAGMENT = /* glsl */ `
  uniform vec3 sun; uniform vec3 color; uniform float own; varying vec3 face;
  void main() {
    float lit = max(own, smoothstep(-0.03, 0.1, dot(normalize(face), sun)));
    gl_FragColor = vec4(color * lit + vec3(0.004, 0.005, 0.01), 1.0);
    #include <colorspace_fragment>
  }
`;
/** m del radio de lo que, a su tamaño, no se distinguiría. */
const SMALLEST = 0.018;

/** Lo que se ve desde un astro de la mesa, en la sala. */
interface Visitor extends Sighting {
  readonly roomWay: Vec3;
  readonly roomSun: Vec3;
}

/** Un astro de la mesa visto desde otro, a su tamaño aparente y con su fase. */
function VisitorDisk({ entity, seen }: { entity: EntityRecord; seen: () => readonly Visitor[] }) {
  const mesh = useRef<Mesh>(null);
  const uniforms = useMemo(() => {
    const model = getPart(entity.type).celestial!(entity.params);
    const color = new Color('#fff1c4');
    if (model.kind !== 'star') color.setRGB(...model.look.colors[1], SRGBColorSpace);
    return {
      sun: { value: new Vector3() },
      color: { value: color },
      own: { value: model.kind === 'star' ? 1 : 0 },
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
    ((current.material as ShaderMaterial).uniforms.sun!.value as Vector3).set(...visitor.roomSun);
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
  withNames,
}: {
  entities: readonly EntityRecord[];
  seen: () => readonly Visitor[];
  withNames: boolean;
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
        <VisitorDisk key={entity.id} entity={entity} seen={seen} />
      ))}
      {withNames && labels.length > 0 && <Labels labels={labels} fade={() => 1} places={places} />}
    </>
  );
}

/** Lo que cambia con la hora, calculado una vez por fotograma. */
function skyAt(days: number, latitude: number) {
  const horizon = horizonAt(days, latitude);
  const [sun, moon] = [sunAt(days), moonAt(days)];
  return {
    horizon,
    planets: PLANETS.map(({ id }) => planetAt(id, days)),
    sun,
    moon,
    roomSun: toRoom(sun, horizon),
    roomMoon: toRoom(moon, horizon),
  };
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
      ...data.figures.map(({ name, at, rank }) => ({
        text: name.toUpperCase(),
        at: directionOf(...at),
        color: '#7fa8d8',
        size: rank === 1 ? 0.13 : 0.085,
        drop: 0,
      })),
      ...data.named.map(([text, ascension, declination]) => ({
        text,
        at: directionOf(ascension, declination),
        color: '#e9eef5',
        size: 0.1,
        drop: 0.12,
      })),
    ],
    [data],
  );

  const now = useRef(skyAt(0, 0));
  const turning = useRef<Group>(null);
  const planets = useRef<Group>(null);
  const backdrop = useRef<ShaderMaterial>(null);
  /** Cuánto se ven las estrellas: de día, o con las luces dadas, casi nada. */
  const seen = useRef(1);
  const shown = usePlanetarium();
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
      lamps: { value: 0 },
    }),
    [],
  );
  useFrame((_, delta) => {
    passSky(Math.min(delta, 0.1));
    const { from, latitude, air } = usePlanetarium.getState();
    const sights = from ? runtime.skyFrom(from) : null;
    // Se ha parado la mesa, o el astro ya no está.
    if (from && !sights) changeSky({ from: null });
    if (settled.current !== from) {
      settled.current = from;
      const largest = [...(sights ?? [])].sort((a, b) => b.size - a.size)[0];
      const { days } = usePlanetarium.getState();
      if (largest) changeSky({ days: highestMoment(toEquator(largest.way), days, latitude) });
    }
    now.current = skyAt(usePlanetarium.getState().days, latitude);
    const { horizon } = now.current;
    visitors.current = (sights ?? []).map((sight) => ({
      ...sight,
      roomWay: toRoom(toEquator(sight.way), horizon),
      roomSun: toRoom(toEquator(sight.sun), horizon),
    }));
    const { roomSun } = now.current;
    const hasAir = air && !sights;
    turning.current?.matrix.copy(matrixOf(horizon));
    turning.current?.updateMatrixWorld(true);
    const wandering = planets.current?.children[0] as Mesh | undefined;
    const position = wandering?.geometry.getAttribute('position');
    if (position) {
      now.current.planets.forEach((at, i) => position.setXYZ(i, ...at));
      position.needsUpdate = true;
    }
    // La primera claridad, con el Sol 18° por debajo del horizonte.
    const day = hasAir ? smooth(-0.2, 0.12, roomSun[1]) : 0;
    const dusk = hasAir
      ? smooth(-0.28, -0.02, roomSun[1]) * (1 - smooth(0.03, 0.3, roomSun[1]))
      : 0;
    const { current } = backdrop;
    if (current) {
      const { uniforms } = current;
      (uniforms.sun!.value as Vector3).set(...roomSun);
      uniforms.day!.value = day;
      uniforms.dusk!.value = dusk;
      uniforms.lamps!.value += ((lampsOn ? 1 : 0) - uniforms.lamps!.value) * Math.min(1, delta * 4);
      seen.current = (1 - smooth(0.02, 0.4, day)) * (1 - 0.8 * uniforms.lamps!.value);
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
        <group ref={planets} visible={!shown.from}>
          <Points geometry={wanderers} fade={starFade} />
        </group>
        {shown.figures && (
          <Lines geometry={figures} color="#3d6ea8" fade={() => seen.current * 0.6} />
        )}
        {shown.ecliptic && <Lines geometry={ecliptic} color="#ffb347" fade={() => 0.75} />}
        {shown.names && <Labels labels={names} fade={starFade} />}
        {shown.names && !shown.from && (
          <Labels
            labels={WANDERERS}
            fade={alwaysSeen}
            places={() => [...now.current.planets, now.current.moon, now.current.sun]}
          />
        )}
      </group>
      <Labels labels={CARDINALS} fade={alwaysSeen} />
      <Disk color="#fff1c4" glows at={() => now.current.roomSun} sun={() => now.current.roomSun} />
      {shown.from ? (
        <Visitors entities={others} seen={() => visitors.current} withNames={shown.names} />
      ) : (
        <>
          <Disk
            color="#e6e3da"
            glows={false}
            at={() => now.current.roomMoon}
            sun={() => now.current.roomSun}
          />
        </>
      )}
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
  return isNear && data ? <Projection data={data} runtime={runtime} /> : null;
}
