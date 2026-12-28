import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  type Group,
  Matrix4,
  type Mesh,
  type ShaderMaterial,
  Vector3,
} from 'three';
import { scale, type Vec3 } from '@/core/math';
import { isLightOn, rulesOf } from '@/entities/simulation';
import { DOME } from '@/game/level/dimensions';
import { passSky, usePlanetarium } from '@/state/planetariumStore';
import { useWorldStore } from '@/state/worldStore';
import {
  directionOf,
  eclipticAt,
  horizonAt,
  moonAt,
  planetAt,
  sunAt,
  toRoom,
  type Horizon,
} from '@/systems/astronomy/ephemeris';
import { createLabels, moveLabels, type SkyLabel } from './skyLabels';

/** Catálogo de `sky.json`. Las estrellas van de cuatro en cuatro: posición (°), magnitud y color. */
interface SkyData {
  readonly stars: readonly number[];
  readonly named: readonly (readonly [string, number, number])[];
  readonly figures: readonly {
    readonly name: string;
    /** 1: de las que todo el mundo conoce. */
    readonly rank: number;
    readonly at: readonly [number, number];
    readonly lines: readonly (readonly (readonly [number, number])[])[];
  }[];
}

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

/** Color de una estrella por su índice B−V: azul la más caliente, anaranjada la más fría. */
function starColor(bv: number): Color {
  const stops = ['#9fbcff', '#cfdcff', '#fff8f0', '#ffe3b0', '#ffc07a', '#ff9d5c'];
  const at = Math.min(Math.max((bv + 0.3) / 0.42, 0), stops.length - 1.001);
  const low = Math.floor(at);
  return new Color(stops[low]).lerp(new Color(stops[low + 1]), at - low);
}

function pointsOf(items: readonly { at: Vec3; mag: number; color: Color }[]): BufferGeometry {
  const geometry = new BufferGeometry();
  const set = (name: string, values: number[], size: number) =>
    geometry.setAttribute(name, new Float32BufferAttribute(values, size));
  set(
    'position',
    items.flatMap(({ at }) => at),
    3,
  );
  set(
    'magnitude',
    items.map(({ mag }) => mag),
    1,
  );
  set(
    'tint',
    items.flatMap(({ color }) => color.toArray()),
    3,
  );
  return geometry;
}

function linesOf(paths: readonly (readonly Vec3[])[]): BufferGeometry {
  const positions = paths.flatMap((path) =>
    path.slice(1).flatMap((end, i) => [...path[i]!, ...end]),
  );
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  return geometry;
}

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
  attribute float magnitude; attribute vec3 tint;
  uniform float ratio;
  varying float height; varying vec3 shade; varying float bright;
  void main() {
    ${PLACE(STARS)}
    shade = tint;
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

/** Del sistema ecuatorial a la sala. */
function matrixOf({ east, zenith, north }: Horizon): Matrix4 {
  return new Matrix4().set(...east, 0, ...zenith, 0, ...scale(north, -1), 0, 0, 0, 0, 1);
}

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

function Projection({ data }: { data: SkyData }) {
  const stars = useMemo(() => {
    const items = [];
    for (let i = 0; i < data.stars.length; i += 4) {
      const [ascension, declination, mag, bv] = data.stars.slice(i, i + 4) as [
        number,
        number,
        number,
        number,
      ];
      items.push({ at: directionOf(ascension, declination), mag, color: starColor(bv) });
    }
    return pointsOf(items);
  }, [data]);
  const figures = useMemo(
    () =>
      linesOf(
        data.figures.flatMap(({ lines }) => lines.map((l) => l.map((p) => directionOf(...p)))),
      ),
    [data],
  );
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
    const { days, latitude, air } = usePlanetarium.getState();
    now.current = skyAt(days, latitude);
    const { horizon, roomSun } = now.current;
    turning.current?.matrix.copy(matrixOf(horizon));
    turning.current?.updateMatrixWorld(true);
    const wandering = planets.current?.children[0] as Mesh | undefined;
    const position = wandering?.geometry.getAttribute('position');
    if (position) {
      now.current.planets.forEach((at, i) => position.setXYZ(i, ...at));
      position.needsUpdate = true;
    }
    // La primera claridad, con el Sol 18° por debajo del horizonte.
    const day = air ? smooth(-0.2, 0.12, roomSun[1]) : 0;
    const dusk = air ? smooth(-0.28, -0.02, roomSun[1]) * (1 - smooth(0.03, 0.3, roomSun[1])) : 0;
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
        <group ref={planets}>
          <Points geometry={wanderers} fade={starFade} />
        </group>
        {shown.figures && (
          <Lines geometry={figures} color="#3d6ea8" fade={() => seen.current * 0.6} />
        )}
        {shown.ecliptic && <Lines geometry={ecliptic} color="#ffb347" fade={() => 0.75} />}
        {shown.names && <Labels labels={names} fade={starFade} />}
        {shown.names && (
          <Labels
            labels={WANDERERS}
            fade={alwaysSeen}
            places={() => [...now.current.planets, now.current.moon, now.current.sun]}
          />
        )}
      </group>
      <Labels labels={CARDINALS} fade={alwaysSeen} />
      <Disk color="#fff1c4" glows at={() => now.current.roomSun} sun={() => now.current.roomSun} />
      <Disk
        color="#e6e3da"
        glows={false}
        at={() => now.current.roomMoon}
        sun={() => now.current.roomSun}
      />
    </group>
  );
}

/** El cielo de la cúpula. El catálogo se carga al acercarse. */
export function DomeView() {
  const [data, setData] = useState<SkyData | null>(null);
  const [isNear, setNear] = useState(false);
  useFrame(({ camera }) => {
    const near = Math.hypot(camera.position.x - DOME.x, camera.position.z - DOME.z) < NEAR;
    if (near !== isNear) setNear(near);
  });
  useEffect(() => {
    if (!isNear || data) return;
    let wanted = true;
    void import('@/systems/astronomy/sky.json').then((file) => {
      if (wanted) setData(file.default as unknown as SkyData);
    });
    return () => {
      wanted = false;
    };
  }, [isNear, data]);
  return isNear && data ? <Projection data={data} /> : null;
}
