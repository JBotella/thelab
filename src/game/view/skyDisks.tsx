import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  Color,
  DoubleSide,
  type Mesh,
  type ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import { add, cross, dot, scale, type Vec3 } from '@/core/math';
import { planetMap } from './planetMaps';
import type { Shade } from '@/systems/astronomy/eclipses';

/** Un disco del cielo, en la sala. Las direcciones son unitarias. */
export interface Disk {
  /** Hacia dónde se dibuja, y rad del centro al borde con que se dibuja. */
  readonly way: Vec3;
  readonly size: number;
  /** Hacia el polo norte celeste: con él giran las manchas de la Luna y la corona. */
  readonly pole: Vec3;
}

export interface SunLook extends Disk {
  /** Lo que lo tapa: dónde se dibuja, y cuántas veces es de grande. null: nada. */
  readonly cover: { readonly way: Vec3; readonly ratio: number; readonly share: number } | null;
}

export interface MoonLook extends Disk {
  /** Hacia el Sol. */
  readonly sun: Vec3;
  readonly shade: Shade | null;
  /** Parte que está en la sombra, de 0 a 1. */
  readonly depth: number;
}

/** Radios del Sol que ocupa su corona. */
const REACH = 7;

/** Hacia los lados de un disco: a la derecha y hacia el norte. */
function axesOf({ way, pole }: Disk): [Vec3, Vec3] {
  const flat = add(pole, scale(way, -dot(pole, way)));
  const up = scale(flat, 1 / Math.max(Math.hypot(...flat), 1e-6));
  return [cross(way, up), up];
}

const VERTEX = /* glsl */ `
  uniform vec3 way; uniform vec3 side; uniform vec3 up; uniform float radius; uniform float reach; uniform float far;
  varying vec2 at; varying float height;
  void main() {
    at = position.xy * 2.0 * reach;
    vec3 spot = way * far + (side * at.x + up * at.y) * radius;
    height = spot.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(spot, 1.0);
  }
`;
const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
`;
/** Todo en radios del Sol. `moon` es el centro de lo que lo tapa, y `ratio`, su radio. */
const SUN = /* glsl */ `
  uniform vec2 moon; uniform float ratio; uniform float share; uniform float air;
  varying vec2 at; varying float height;
  ${NOISE}
  void main() {
    if (height < 0.0) discard;
    // Cerca del horizonte, el aire se queda con el azul: se ve anaranjado.
    float high = mix(1.0, smoothstep(0.0, 1.6, height), air);
    float r = length(at);
    float soft = max(fwidth(r), 0.004);
    float open = ratio > 0.0 ? smoothstep(-soft, soft, length(at - moon) - ratio) : 1.0;
    float disk = 1.0 - smoothstep(1.0 - soft, 1.0 + soft, r);
    float limb = 0.5 + 0.5 * sqrt(max(0.0, 1.0 - r * r));
    vec3 color = mix(vec3(1.0, 0.42, 0.12), vec3(1.0, 0.93, 0.74), high) * disk * limb * 1.4 * open;

    // Resplandor del aire: se va con la luz.
    float left = 1.0 - share;
    color += vec3(1.0, 0.85, 0.55) * exp(-max(r - 1.0, 0.0) * 2.2) * 0.2 * air * left * (1.0 - disk);

    // El anillo de diamante: el último trozo de Sol, tan fuerte que deslumbra.
    float last = smoothstep(0.975, 0.997, share) * (1.0 - smoothstep(0.99995, 1.0, share));
    vec2 bead = length(moon) > 1e-5 ? -normalize(moon) : vec2(1.0, 0.0);
    float spark = length(at - bead);
    color += vec3(1.0, 0.95, 0.85) * last * (exp(-spark * 5.0) * 1.8 + exp(-spark * 1.7) * 0.35);

    // Con el Sol tapado se ven la corona, que siempre está ahí, y el borde rosa.
    float total = smoothstep(0.994, 1.0, share);
    if (total > 0.0) {
      float turn = atan(at.y, at.x);
      vec2 round = vec2(cos(turn), sin(turn));
      float rays = noise(round * 3.1 + 4.0) * 0.6 + noise(round * 9.0 + 9.0) * 0.28 + noise(round * 26.0) * 0.12;
      // Más larga por el ecuador del Sol que por sus polos.
      float stretch = 0.75 + 0.5 * round.x * round.x + 0.75 * (rays - 0.5);
      float away = max(r - 0.97, 0.0);
      float corona = exp(-away * 3.6) * 0.95 + exp(-away * 1.15 / max(stretch, 0.25)) * 0.34 * (0.45 + rays);
      corona *= 1.0 - smoothstep(4.2, 6.8, r);
      color += vec3(0.86, 0.92, 1.0) * corona * open * total;
      float flame = noise(round * 7.0 + 21.0);
      float tongue = 0.02 + 0.09 * smoothstep(0.72, 0.9, flame);
      color += vec3(1.0, 0.22, 0.32) * (1.0 - smoothstep(tongue * 0.5, tongue, away)) * open * total;
    }
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;
/** Todo en radios de la Luna. */
const MOON = /* glsl */ `
  uniform vec3 way; uniform vec3 side; uniform vec3 up; uniform vec3 sun;
  uniform vec3 offset; uniform float umbra; uniform float penumbra; uniform float depth;
  uniform sampler2D map;
  varying vec2 at; varying float height;
  void main() {
    if (height < 0.0) discard;
    float r = length(at);
    float soft = max(fwidth(r), 0.004);
    float disk = 1.0 - smoothstep(1.0 - soft * 1.5, 1.0, r);
    vec3 face = side * at.x + up * at.y - way * sqrt(max(0.0, 1.0 - r * r));
    float lit = smoothstep(-0.02, 0.18, dot(face, sun));
    // Desde aquí se ve siempre la misma cara: el centro del mapa.
    float deep = sqrt(max(0.0, 1.0 - r * r));
    vec2 spotOn = vec2(0.5 + atan(at.x, deep) / 6.2831853, 0.5 + asin(clamp(at.y, -1.0, 1.0)) / 3.1415927);
    vec3 ground = texture2D(map, spotOn).rgb * 1.7;
    vec3 light = vec3(1.0);
    if (penumbra > 0.0) {
      vec3 spot = offset + face;
      float d = length(spot - sun * dot(spot, sun));
      // En la penumbra solo llega una parte del Sol; en la sombra, la luz roja que dobla el aire.
      float part = clamp((d - umbra) / max(penumbra - umbra, 1e-4), 0.0, 1.0);
      float inward = clamp(d / max(umbra, 1e-4), 0.0, 1.0);
      vec3 red = mix(vec3(0.24, 0.035, 0.012), vec3(0.78, 0.25, 0.09), pow(inward, 2.5));
      red += vec3(0.05, 0.16, 0.2) * smoothstep(0.9, 1.0, inward);
      // El ojo se acostumbra a la oscuridad: el rojo se nota cuando ya casi no queda blanco.
      red *= mix(0.22, 1.0, smoothstep(0.55, 1.0, depth));
      light = mix(red, vec3(1.0), smoothstep(0.0, 1.0, part) * step(umbra, d));
    }
    gl_FragColor = vec4(ground * light * lit * disk, 1.0);
    #include <colorspace_fragment>
  }
`;

const common = (reach: number, far: number) => ({
  way: { value: new Vector3() },
  side: { value: new Vector3() },
  up: { value: new Vector3() },
  radius: { value: 0 },
  reach: { value: reach },
  far: { value: far },
});

function place(uniforms: ShaderMaterial['uniforms'], disk: Disk, far: number) {
  const axes = axesOf(disk);
  (uniforms.way!.value as Vector3).set(...disk.way);
  (uniforms.side!.value as Vector3).set(...axes[0]);
  (uniforms.up!.value as Vector3).set(...axes[1]);
  uniforms.radius!.value = far * Math.tan(disk.size);
  return axes;
}

/** El Sol: su disco, lo que lo tapa y, cuando no queda nada de él, la corona. */
export function SunDisk({
  look,
  far,
  air,
}: {
  look: () => SunLook | null;
  far: number;
  air: () => number;
}) {
  const mesh = useRef<Mesh>(null);
  const uniforms = useMemo(
    () => ({
      ...common(REACH, far),
      moon: { value: new Vector2() },
      ratio: { value: 0 },
      share: { value: 0 },
      air: { value: 0 },
    }),
    [far],
  );
  useFrame(() => {
    const { current } = mesh;
    const now = look();
    if (!current) return;
    current.visible = now !== null;
    if (!now) return;
    const { uniforms: values } = current.material as ShaderMaterial;
    const [side, up] = place(values, now, far);
    values.air!.value = air();
    values.ratio!.value = now.cover?.ratio ?? 0;
    values.share!.value = now.cover?.share ?? 0;
    if (!now.cover) return;
    // Sobre el plano en el que se dibuja el Sol, que es el que toca a la cúpula en su centro.
    const ahead = Math.max(dot(now.cover.way, now.way), 0.05);
    const flat = scale(now.cover.way, 1 / (ahead * Math.tan(now.size)));
    (values.moon!.value as Vector2).set(dot(flat, side), dot(flat, up));
  });
  return (
    <mesh ref={mesh} frustumCulled={false} renderOrder={3}>
      <planeGeometry args={[1, 1]} />
      <shaderMaterial
        vertexShader={VERTEX}
        fragmentShader={SUN}
        uniforms={uniforms}
        side={DoubleSide}
        blending={AdditiveBlending}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}

/** La Luna, con su fase y la sombra de la Tierra. */
export function MoonDisk({ look, far }: { look: () => MoonLook; far: number }) {
  const mesh = useRef<Mesh>(null);
  const mask = useRef<Mesh>(null);
  const uniforms = useMemo(
    () => ({
      ...common(1.05, far),
      sun: { value: new Vector3() },
      offset: { value: new Vector3() },
      umbra: { value: 0 },
      penumbra: { value: 0 },
      depth: { value: 0 },
      map: { value: planetMap('luna') },
    }),
    [far],
  );
  useFrame(() => {
    const { current } = mesh;
    if (!current) return;
    const now = look();
    const { uniforms: values } = current.material as ShaderMaterial;
    place(values, now, far);
    (values.sun!.value as Vector3).set(...now.sun);
    (values.offset!.value as Vector3).set(...(now.shade?.offset ?? [0, 0, 0]));
    values.umbra!.value = now.shade?.umbra ?? 0;
    values.penumbra!.value = now.shade?.penumbra ?? 0;
    values.depth!.value = now.depth;
    mask.current?.position.set(...scale(now.way, far));
    mask.current?.scale.setScalar(far * Math.tan(now.size) * 0.99);
  });
  return (
    <>
      {/* No se ve: tapa las estrellas que hay detrás. */}
      <mesh ref={mask} renderOrder={0.5}>
        <sphereGeometry args={[1, 24, 16]} />
        <meshBasicMaterial color={new Color(0)} colorWrite={false} transparent />
      </mesh>
      <mesh ref={mesh} frustumCulled={false} renderOrder={4}>
        <planeGeometry args={[1, 1]} />
        <shaderMaterial
          vertexShader={VERTEX}
          fragmentShader={MOON}
          uniforms={uniforms}
          side={DoubleSide}
          blending={AdditiveBlending}
          transparent
          depthTest={false}
          depthWrite={false}
        />
      </mesh>
    </>
  );
}
