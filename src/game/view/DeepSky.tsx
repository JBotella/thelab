import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  type ShaderMaterial,
} from 'three';
import { useSessionStore } from '@/state/sessionStore';
import { directionOf } from '@/systems/astronomy/ephemeris';
import type { SkyData } from '@/systems/astronomy/skyCatalog';

/** px que ocupa al menos, para que lo pequeño también se encuentre. */
const LEAST = 7;
const KINDS = ['Galaxia', 'Nebulosa', 'Cúmulo'];

const VERTEX = /* glsl */ `
  attribute vec4 looks; attribute float magnitude;
  uniform float radius; uniform float pixels; uniform float ratio; uniform float zoom;
  varying float height; varying vec4 look; varying float bright; varying float wide;
  void main() {
    vec3 way = mat3(modelMatrix) * normalize(position);
    height = way.y;
    look = looks;
    // Con más aumento se recoge más luz: salen los más débiles.
    bright = clamp(1.0 - (magnitude - 3.0 - 2.2 * log2(zoom)) * 0.3, 0.0, 1.0);
    vec4 center = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    // Desde fuera no se dibujan: son planos, y asomarían por el borde de la cúpula.
    if (distance(cameraPosition, center.xyz) > radius) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }
    // Más cerca, en la misma línea de la vista: lo ancho se saldría de la cúpula.
    vec3 spot = (viewMatrix * vec4(center.xyz + way * radius, 1.0)).xyz * 0.8;
    gl_Position = projectionMatrix * vec4(spot, 1.0);
    wide = max(looks.x * projectionMatrix[1][1] * pixels * 0.5, ${LEAST}.0 * ratio);
    gl_PointSize = wide;
  }
`;
const FRAGMENT = /* glsl */ `
  uniform float fade; varying float height; varying vec4 look; varying float bright; varying float wide;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + look.w * 7.0) * 43758.5453); }
  void main() {
    if (height < 0.0 || bright <= 0.0) discard;
    vec2 at = gl_PointCoord * 2.0 - 1.0;
    // Cada una, inclinada a su manera.
    float turn = look.w * 2.4;
    at = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * at;
    float r = length(at * vec2(1.0, 1.0 / look.y));
    if (r > 1.0) discard;
    float edge = 1.0 - smoothstep(0.6, 1.0, r);
    vec3 color;
    if (look.z < 0.5) {
      // Galaxia: el centro, amarillento y mucho más brillante; los brazos, azulados.
      float arms = 0.75 + 0.25 * sin(atan(at.y / look.y, at.x) * 2.0 + r * 9.0);
      color = vec3(1.0, 0.86, 0.66) * exp(-r * 7.0) + vec3(0.42, 0.5, 0.72) * exp(-r * 2.4) * 0.5 * arms;
    } else if (look.z < 1.5) {
      float puff = 0.65 + 0.35 * sin(at.x * 5.0 + sin(at.y * 4.0 + look.w)) * sin(at.y * 6.0 + look.w);
      color = (vec3(0.75, 0.3, 0.42) * exp(-r * 2.2) + vec3(0.3, 0.5, 0.55) * exp(-r * 5.0)) * puff;
    } else {
      // Cúmulo: muchas estrellas apretadas, y su resplandor.
      vec2 cell = floor(at * 9.0);
      vec2 inside = fract(at * 9.0) - 0.5 - (vec2(hash(cell), hash(cell + 3.7)) - 0.5) * 0.6;
      float lit = step(hash(cell + 9.1), exp(-r * 1.8));
      float grain = smoothstep(0.22, 0.02, length(inside)) * lit * smoothstep(14.0, 40.0, wide);
      color = vec3(0.8, 0.87, 1.0) * (grain * 0.9 + exp(-r * 4.0) * 0.35);
    }
    gl_FragColor = vec4(color * edge * bright * fade * smoothstep(0.0, 0.05, height), 1.0);
    #include <colorspace_fragment>
  }
`;

/** Galaxias, nebulosas y cúmulos, del tamaño con que se ven de verdad. `radius`: m al centro. */
export function DeepSky({
  deep,
  radius,
  fade,
}: {
  deep: SkyData['deep'];
  radius: number;
  fade: () => number;
}) {
  const geometry = useMemo(() => {
    const made = new BufferGeometry();
    const set = (name: string, values: number[], size: number) =>
      made.setAttribute(name, new Float32BufferAttribute(values, size));
    set(
      'position',
      deep.flatMap(([, ascension, declination]) => directionOf(ascension, declination)),
      3,
    );
    set(
      'magnitude',
      deep.map(([, , , mag]) => mag),
      1,
    );
    // Tamaño en rad, lo achatada que está, qué es, y un número para que no haya dos iguales.
    set(
      'looks',
      deep.flatMap(([, , , , kind, long, wide], i) => [
        (long / 60) * (Math.PI / 180),
        wide / long,
        KINDS.indexOf(kind),
        i + 1,
      ]),
      4,
    );
    return made;
  }, [deep]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const material = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      fade: { value: 1 },
      zoom: { value: 1 },
      ratio: { value: 1 },
      pixels: { value: 1000 },
      radius: { value: radius },
    }),
    [radius],
  );
  useFrame(({ gl }) => {
    const own = material.current?.uniforms;
    if (!own) return;
    own.fade!.value = fade();
    own.zoom!.value = useSessionStore.getState().zoom;
    own.ratio!.value = gl.getPixelRatio();
    own.pixels!.value = gl.domElement.height;
  });
  return (
    <points geometry={geometry} frustumCulled={false} renderOrder={2}>
      <shaderMaterial
        ref={material}
        vertexShader={VERTEX}
        fragmentShader={FRAGMENT}
        uniforms={uniforms}
        blending={AdditiveBlending}
        transparent
        depthWrite={false}
      />
    </points>
  );
}
