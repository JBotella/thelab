import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BufferGeometry,
  ClampToEdgeWrapping,
  Color,
  DataTexture,
  LinearFilter,
  ShaderMaterial,
  Vector3,
  type Group,
  type Mesh,
} from 'three';
import { effects } from '@/engine/rendering/effects';
import { glowAt } from '@/engine/rendering/glow';
import type { EntityId } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';

/** Las que se pintan a la vez. */
const MOST = 6;
const SLOTS = Array.from({ length: MOST }, (_, i) => i);
/** °C hasta los que llega la tira de colores, y cuántos tiene. */
const HOTTEST = 1800;
const SHADES = 256;
/** m de radio de una mancha que apenas se ve, y del resplandor que se le pone. */
const TINY = 0.004;
const HALO = 0.018;
const [halo, tint] = [new Vector3(), new Color()];
const NOTHING = new BufferGeometry();

/** La luz que da algo a cada temperatura, para que el sombreador no tenga que saberlo. */
function createScale(): DataTexture {
  const data = new Uint8Array(SHADES * 4);
  for (let i = 0; i < SHADES; i++) {
    const glow = glowAt((i / (SHADES - 1)) * HOTTEST);
    if (!glow) continue;
    glow.color.forEach((n, k) => (data[i * 4 + k] = Math.round(n * 255)));
    data[i * 4 + 3] = Math.round((glow.strength / 1.5) * 255);
  }
  const texture = new DataTexture(data, SHADES, 1);
  texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Suma luz a una malla ya dibujada, solo alrededor de un punto. */
const createGlow = (scale: DataTexture) =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    uniforms: {
      scale: { value: scale },
      spot: { value: new Vector3() },
      radius: { value: 1 },
      core: { value: 0 },
      rise: { value: 0 },
      steep: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec3 place;
      void main() {
        place = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D scale;
      uniform vec3 spot;
      uniform float radius, core, rise, steep;
      varying vec3 place;
      vec4 shine( float celsius ) {
        return texture2D( scale, vec2( celsius / ${HOTTEST.toFixed(1)}, 0.5 ) );
      }
      void main() {
        float away = distance( place, spot ) / radius;
        vec4 here = shine( core + rise / sqrt( 1.0 + steep * away * away ) );
        vec4 rest = shine( core );
        // El resto de la pieza ya da la suya.
        vec3 light = here.rgb * here.a - rest.rgb * rest.a;
        gl_FragColor = vec4( max( light, 0.0 ) * 1.5, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

/** Lo que está al rojo solo donde le da una llama. */
export function HotSpots({
  runtime,
  meshes,
}: {
  runtime: GameRuntime;
  meshes: ReadonlyMap<EntityId, Mesh>;
}) {
  const group = useRef<Group>(null);
  const scale = useMemo(() => createScale(), []);
  const materials = useMemo(() => SLOTS.map(() => createGlow(scale)), [scale]);
  useEffect(
    () => () => {
      scale.dispose();
      for (const material of materials) material.dispose();
    },
    [scale, materials],
  );

  useFrame(() => {
    if (!group.current) return;
    const children = group.current.children as Mesh<BufferGeometry, ShaderMaterial>[];
    let used = 0;
    for (const { id, core, rise, at, radius, steep } of runtime.hotSpots) {
      const mesh = meshes.get(id);
      if (used >= MOST) break;
      const glow = glowAt(core + rise);
      if (!mesh?.visible || !glow) continue;
      if (radius < TINY) {
        // La de un láser no llega a verse: se ve lo que alumbra a su alrededor.
        halo
          .set(...at)
          .multiply(mesh.scale)
          .applyQuaternion(mesh.quaternion)
          .add(mesh.position);
        tint.setRGB(...glow.color);
        effects.puff(halo, HALO, { color: tint, opacity: 0.5 * glow.strength, glow: 1 });
      }
      const patch = children[used++]!;
      patch.visible = true;
      patch.geometry = mesh.geometry;
      patch.position.copy(mesh.position);
      patch.quaternion.copy(mesh.quaternion);
      patch.scale.copy(mesh.scale);
      const { uniforms } = patch.material;
      uniforms.spot!.value.set(...at);
      uniforms.radius!.value = radius;
      uniforms.core!.value = core;
      uniforms.rise!.value = rise;
      uniforms.steep!.value = steep;
    }
    for (const patch of children.slice(used)) {
      patch.visible = false;
      patch.geometry = NOTHING;
    }
  });

  return (
    <group ref={group}>
      {SLOTS.map((i) => (
        // La forma es de la pieza: no se puede borrar con la mancha.
        <mesh
          key={i}
          geometry={NOTHING}
          material={materials[i]}
          visible={false}
          raycast={() => null}
          dispose={null}
        />
      ))}
    </group>
  );
}
