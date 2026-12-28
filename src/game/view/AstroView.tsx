import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { add, rotate, scale, toLocal, type Vec3 } from '@/core/math';
import { getPart } from '@/entities/registry';
import type { CelestialModel, EntityId, EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { previewOf } from '@/state/astronomy';
import { useEditorStore } from '@/state/editorStore';
import { useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';
import { AU } from '@/systems/astronomy/Orbits';
import { FAR_SUN, tablesOf } from '@/systems/astronomy/Orrery';
import { FollowPiece } from './FollowPiece';
import { planetMap } from './planetMaps';

const NOISE = /* glsl */ `
  float hash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z);
  }
  float cloud(vec3 p) { return 0.55 * noise(p) + 0.28 * noise(p * 2.1) + 0.17 * noise(p * 4.3); }
`;
const VERTEX = /* glsl */ `
  varying vec3 vLocal; varying vec3 vWorld; varying vec3 vNormal; varying vec2 vMap;
  void main() {
    vMap = uv;
    vLocal = normalize(position);
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
/** La luz viene de su estrella: por eso tiene fases. */
const PLANET = /* glsl */ `
  uniform vec3 low; uniform vec3 high; uniform float bands; uniform vec3 sun; uniform float shade;
  uniform sampler2D map; uniform float mapped; uniform vec3 air; uniform float clouds;
  varying vec3 vLocal; varying vec3 vWorld; varying vec3 vNormal; varying vec2 vMap;
  ${NOISE}
  void main() {
    float mixing;
    if (bands > 0.0) {
      float swirl = cloud(vLocal * vec3(3.0, 9.0, 3.0)) - 0.5;
      mixing = 0.5 + 0.5 * sin(vLocal.y * bands * 3.14159 + swirl * 2.2);
    } else {
      // Cada color, su dibujo: si no, todas las lunas tendrían la misma mancha.
      vec3 seed = low * 37.0 + high * 11.0;
      float patches = cloud(vLocal * 3.1 + seed) * 0.6 + cloud(vLocal * 9.0 + seed) * 0.4;
      mixing = smoothstep(0.3, 0.7, patches);
    }
    vec3 color = mapped > 0.5 ? texture2D(map, vMap).rgb * 1.25 : mix(low, high, mixing);
    if (clouds > 0.5) {
      vec3 at = vLocal * vec3(2.6, 5.0, 2.6);
      float puff = smoothstep(0.52, 0.78, cloud(at + cloud(at * 1.7) * 0.9 + 11.0));
      color = mix(color, vec3(0.95), puff * 0.85);
    }
    // El aire, visto de lado, en el borde.
    float facing = max(dot(normalize(vNormal), normalize(cameraPosition - vWorld)), 0.0);
    color += air * pow(1.0 - facing, 2.5) * 0.7;
    float lit = smoothstep(-0.06, 0.25, dot(normalize(vNormal), normalize(sun - vWorld)));
    // En un eclipse solo le llega la luz rojiza que dobla el aire del planeta.
    vec3 light = mix(vec3(1.15), vec3(0.34, 0.09, 0.04), shade);
    // La claridad de la sala: sin ella, media mesa vería solo caras de noche, casi negras.
    float room = mix(0.3, 0.05, shade);
    gl_FragColor = vec4(color * max(vec3(room), light * lit), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
const STAR = /* glsl */ `
  uniform vec3 tint; uniform float time;
  varying vec3 vLocal; varying vec3 vWorld; varying vec3 vNormal;
  ${NOISE}
  void main() {
    float facing = max(dot(normalize(vNormal), normalize(cameraPosition - vWorld)), 0.0);
    float grain = cloud(vLocal * 7.0 + time * 0.12);
    vec3 color = tint * tint * (0.3 + 0.75 * grain) * (0.4 + 0.7 * facing);
    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
const HALO = /* glsl */ `
  uniform vec3 tint;
  varying vec3 vLocal; varying vec3 vWorld; varying vec3 vNormal;
  void main() {
    float facing = max(dot(normalize(vNormal), normalize(cameraPosition - vWorld)), 0.0);
    gl_FragColor = vec4(tint, pow(facing, 3.0) * 0.45);
    #include <colorspace_fragment>
  }
`;

/** Anillos de Saturno, en radios suyos: el C, casi transparente; el B; el hueco de Cassini; y el A. */
const RING_VERTEX = /* glsl */ `
  uniform float radius; varying float reach;
  void main() {
    reach = length(position.xy) / radius;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const RING = /* glsl */ `
  varying float reach;
  float edge(float from, float to) { return smoothstep(from, from + 0.02, reach) - smoothstep(to - 0.02, to, reach); }
  void main() {
    float grain = 0.82 + 0.18 * sin(reach * 95.0) * sin(reach * 41.0 + 1.0);
    // De lejos, las rayas finas no caben en un píxel y harían aguas.
    grain = mix(grain, 0.82, smoothstep(0.004, 0.015, fwidth(reach)));
    float dense = edge(1.24, 1.53) * 0.28 + edge(1.52, 1.95) * 0.95 + edge(2.03, 2.27) * 0.7;
    gl_FragColor = vec4(vec3(0.72, 0.6, 0.42) * grain, dense * grain);
    #include <colorspace_fragment>
  }
`;

/** Color de algo que brilla a esos kelvin: rojo, amarillo, blanco o azul. */
function starColor(kelvin: number): Color {
  const t = Math.min(400, Math.max(10, kelvin / 100));
  const channel = (value: number) => Math.min(1, Math.max(0, value / 255));
  const red = t <= 66 ? 255 : 329.7 * (t - 60) ** -0.1332;
  const green = t <= 66 ? 99.47 * Math.log(t) - 161.1 : 288.1 * (t - 60) ** -0.0755;
  const blue = t >= 66 ? 255 : t <= 19 ? 0 : 138.5 * Math.log(t - 10) - 305;
  return new Color().setRGB(channel(red), channel(green), channel(blue), SRGBColorSpace);
}

const toLinear = (color: Vec3) => new Color().setRGB(...color, SRGBColorSpace);

const UP = new Vector3(0, 1, 0);
const SEGMENTS = 48;
/** De donde viene la luz de un planeta suelto. */
const ELSEWHERE: Vec3 = [30, 60, 40];
/** rad/s con los que se ve girar sobre sí mismo: a su ritmo de verdad, sería un borrón. */
const SPIN = 0.25;

function Globe({
  entity,
  model,
  star,
  table,
  runtime,
}: {
  entity: EntityRecord;
  table: EntityRecord | null;
  model: CelestialModel;
  star: EntityId | null;
  runtime: GameRuntime;
}) {
  const drawn = entity.params.radius!;
  const scaled = table && getPart(table.type).orrery!(table.params);
  const toScale = scaled?.toScale ?? false;
  const radius = toScale ? (model.radius * scaled!.radius) / scaled!.span : drawn;
  const spinning = useRef<Group>(null);
  const globe = useRef<Mesh<BufferGeometry, ShaderMaterial>>(null);
  const materials = useMemo(() => {
    if (model.kind === 'star') {
      const uniforms = { tint: { value: starColor(model.kelvin) }, time: { value: 0 } };
      return {
        body: new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: STAR, uniforms }),
        halo: new ShaderMaterial({
          vertexShader: VERTEX,
          fragmentShader: HALO,
          uniforms: { tint: uniforms.tint },
          transparent: true,
          depthWrite: false,
          blending: AdditiveBlending,
        }),
      };
    }
    const [low, high] = model.look.colors;
    const uniforms = {
      low: { value: toLinear(low) },
      high: { value: toLinear(high) },
      bands: { value: model.look.bands },
      sun: { value: new Vector3(...ELSEWHERE) },
      shade: { value: 0 },
      map: { value: model.look.map ? planetMap(model.look.map) : null },
      mapped: { value: model.look.map ? 1 : 0 },
      air: { value: model.look.air ? toLinear(model.look.air) : new Color(0) },
      clouds: { value: model.look.clouds ? 1 : 0 },
    };
    return {
      body: new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: PLANET, uniforms }),
      halo: null,
    };
  }, [model]);
  useEffect(
    () => () => {
      materials.body.dispose();
      materials.halo?.dispose();
    },
    [materials],
  );
  useFrame((_, delta) => {
    if (spinning.current) spinning.current.rotation.y += delta * SPIN;
    if (!globe.current) return;
    const { time, sun, shade } = globe.current.material.uniforms;
    if (time) time.value += delta;
    if (shade) shade.value = runtime.astroOf(entity.id)?.eclipse === 'lunar' ? 1 : 0;
    const frame = table && runtime.poseOf(table.id);
    const far = frame && add(frame.position, rotate(frame.rotation, scale(FAR_SUN, 1000)));
    if (sun) sun.value.set(...((star && runtime.poseOf(star)?.position) ?? far ?? ELSEWHERE));
  });
  const ringed = model.kind === 'planet' && model.look.rings;
  return (
    <FollowPiece id={entity.id} runtime={runtime}>
      <group ref={spinning}>
        <mesh ref={globe} material={materials.body}>
          <sphereGeometry args={[radius, SEGMENTS, SEGMENTS / 2]} />
        </mesh>
      </group>
      {materials.halo && (
        <mesh material={materials.halo}>
          <sphereGeometry args={[radius * 1.7, SEGMENTS, SEGMENTS / 2]} />
        </mesh>
      )}
      {toScale && (
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[drawn * 0.92, drawn, 48]} />
          <meshBasicMaterial color="#6fd6ff" transparent opacity={0.6} side={2} />
        </mesh>
      )}
      {model.kind === 'comet' && <Tail id={entity.id} star={star} size={drawn} runtime={runtime} />}
      {ringed && (
        <mesh rotation={[Math.PI / 2 - 0.4, 0, 0]}>
          <ringGeometry args={[radius * 1.24, radius * 2.27, 96]} />
          <shaderMaterial
            vertexShader={RING_VERTEX}
            fragmentShader={RING}
            uniforms={{ radius: { value: radius } }}
            transparent
            side={2}
            depthWrite={false}
          />
        </mesh>
      )}
    </FollowPiece>
  );
}

/** Cola de un cometa: hacia el lado contrario de la estrella, y más larga cuanto más cerca. */
function Tail({
  id,
  star,
  size,
  runtime,
}: {
  id: EntityId;
  star: EntityId | null;
  size: number;
  runtime: GameRuntime;
}) {
  const ref = useRef<Group>(null);
  useFrame(() => {
    const [own, sun] = [runtime.poseOf(id), star ? runtime.poseOf(star) : null];
    const reach = runtime.astroOf(id)?.orbit?.distance;
    if (!ref.current) return;
    ref.current.visible = Boolean(own && sun && reach);
    if (!own || !sun || !reach) return;
    const away = new Vector3(...own.position).sub(new Vector3(...sun.position));
    ref.current.quaternion.setFromUnitVectors(UP, away.normalize());
    const long = size * Math.min(16, Math.max(1.5, (16 * AU) / reach));
    ref.current.scale.set(size, long, size);
  });
  return (
    <group ref={ref}>
      <mesh position={[0, 0.5, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[1.4, 1, 24, 1, true]} />
        <meshBasicMaterial
          color="#9fdcff"
          transparent
          opacity={0.3}
          side={2}
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </mesh>
    </group>
  );
}

const POINTS = 420;
/** Parte de su distancia al centro que ha de moverse un astro para alargar su estela. */
const STRIDE = 0.02;
const FINEST = 0.0015;

/** Por dónde ha pasado, en el sistema de la mesa: cuanto más atrás, más tenue. */
function Trail({
  astro,
  table,
  runtime,
}: {
  astro: EntityRecord;
  table: EntityRecord;
  runtime: GameRuntime;
}) {
  const line = useMemo(() => {
    const geometry = new BufferGeometry();
    for (const [name, size] of [
      ['position', 3],
      ['color', 4],
    ] as const) {
      const attribute = new BufferAttribute(new Float32Array(POINTS * size), size);
      attribute.setUsage(DynamicDrawUsage);
      geometry.setAttribute(name, attribute);
    }
    const material = new LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
    });
    const created = new Line(geometry, material);
    created.frustumCulled = false;
    return created;
  }, []);
  useEffect(
    () => () => {
      line.geometry.dispose();
      line.material.dispose();
    },
    [line],
  );
  const drawn = useRef<Line<BufferGeometry, LineBasicMaterial>>(null);
  const points = useRef<Vec3[]>([]);
  const days = useRef(0);
  useFrame(() => {
    const clock = runtime.tableOf(table.id);
    const time = (clock?.risen && clock.days) || 0;
    // Ha vuelto al principio.
    if (time < days.current || time === 0) points.current = [];
    days.current = time;
    const pose = runtime.poseOf(astro.id);
    if (time > 0 && pose && !runtime.isGone(astro.id)) {
      const at = toLocal(runtime.poseOf(table.id)!, pose.position);
      const last = points.current.at(-1);
      const step = Math.max(FINEST, Math.hypot(at[0], at[2]) * STRIDE);
      const moved = last && Math.hypot(at[0] - last[0], at[1] - last[1], at[2] - last[2]);
      if (!last || moved! > step) {
        points.current.push(at);
        if (points.current.length > POINTS - 1) points.current.shift();
      }
    }
    const shown = points.current;
    const geometry = drawn.current?.geometry;
    if (!geometry) return;
    const { position, color } = geometry.attributes as Record<string, BufferAttribute>;
    shown.forEach((at, i) => {
      position!.setXYZ(i, ...at);
      color!.setXYZW(i, 0.25, 0.75, 1, 0.95 * (i / shown.length));
    });
    position!.needsUpdate = color!.needsUpdate = true;
    geometry.setDrawRange(0, shown.length);
  });
  return (
    <FollowPiece id={table.id} runtime={runtime}>
      <primitive ref={drawn} object={line} />
    </FollowPiece>
  );
}

/** Flecha con la velocidad de un astro: más larga cuanto más deprisa va. */
function SpeedArrow({
  astro,
  table,
  runtime,
}: {
  astro: EntityRecord;
  table: EntityRecord;
  runtime: GameRuntime;
}) {
  const ref = useRef<Group>(null);
  const shaft = useRef<Group>(null);
  const world = useWorldStore((state) => state.world);
  useFrame(() => {
    const arrow = ref.current;
    if (!arrow || !shaft.current) return;
    const preview = previewOf(world, astro.id);
    const isLive = runtime.astroOf(astro.id) !== null;
    const heading = isLive
      ? runtime.headingOf(astro.id)
      : preview?.headingOf(astro.id, table.transform);
    const pose = runtime.poseOf(astro.id);
    // La referencia es la velocidad con la que empieza una órbita redonda.
    const { share } = getPart(astro.type).celestial!(astro.params);
    const first = preview?.readingOf(astro.id)?.orbit?.speed;
    arrow.visible = Boolean(heading && pose && first) && !runtime.isGone(astro.id);
    if (!heading || !pose || !first) return;
    const long = (table.params.radius! * 0.22 * Math.hypot(...heading) * share) / first;
    const direction = new Vector3(...heading).normalize();
    arrow.position.set(...pose.position).addScaledVector(direction, astro.params.radius!);
    arrow.quaternion.setFromUnitVectors(UP, direction);
    shaft.current.scale.set(1, Math.max(long, 1e-4), 1);
    arrow.children[1]!.position.y = long;
  });
  const thick = table.params.radius! * 0.004;
  return (
    <group ref={ref}>
      <group ref={shaft}>
        <mesh position={[0, 0.5, 0]}>
          <cylinderGeometry args={[thick, thick, 1, 8]} />
          <meshBasicMaterial color="#ffd23f" />
        </mesh>
      </group>
      <mesh>
        <coneGeometry args={[thick * 3, thick * 8, 12]} />
        <meshBasicMaterial color="#ffd23f" />
      </mesh>
    </group>
  );
}

/** Tablero oscuro de la mesa, con un círculo cada cuarto de su alcance. */
function Board({ table, runtime }: { table: EntityRecord; runtime: GameRuntime }) {
  const { radius, top } = getPart(table.type).orrery!(table.params);
  return (
    <FollowPiece id={table.id} runtime={runtime}>
      <group position={[0, top + 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <mesh>
          <circleGeometry args={[radius * 0.97, 96]} />
          <meshStandardMaterial color="#0c1420" roughness={0.6} />
        </mesh>
        {[0.25, 0.5, 0.75, 0.96].map((share) => (
          <mesh key={share} position={[0, 0, 0.001]}>
            <ringGeometry args={[radius * share - 0.0025, radius * share, 96]} />
            <meshBasicMaterial color="#2f6f86" />
          </mesh>
        ))}
      </group>
    </FollowPiece>
  );
}

/** Mesas de órbitas y sus astros. */
export function AstroView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const selection = useEditorStore((state) => state.selection);
  const building = useSessionStore((state) => state.mode === 'build');
  const aimed = useSessionStore((state) => state.aimed);
  const { tables, astros } = useMemo(() => {
    const all = Object.values(entities);
    const tableOf = tablesOf(all);
    const found = all.flatMap((entity) => {
      const model = getPart(entity.type).celestial?.(entity.params);
      if (!model) return [];
      return [{ entity, model, table: tableOf.get(entity.id) ?? null }];
    });
    return {
      tables: all.filter(({ type }) => getPart(type).orrery),
      astros: found.map((astro) => {
        const stars = found.filter(
          ({ table, model }) => table && table === astro.table && model.kind === 'star',
        );
        stars.sort((a, b) => b.model.mass - a.model.mass);
        return { ...astro, star: stars[0]?.entity.id ?? null };
      }),
    };
  }, [entities]);
  const isPointed = (id: EntityId) => (building ? selection.includes(id) : aimed === id);
  return (
    <>
      {tables.map((table) => (
        <Board key={table.id} table={table} runtime={runtime} />
      ))}
      {astros.map(({ entity, model, table, star }) => (
        <group key={entity.id}>
          <Globe entity={entity} model={model} star={star} table={table} runtime={runtime} />
          {table && !entity.params.away && <Trail astro={entity} table={table} runtime={runtime} />}
          {table && isPointed(entity.id) && (
            <SpeedArrow astro={entity} table={table} runtime={runtime} />
          )}
        </group>
      ))}
    </>
  );
}
