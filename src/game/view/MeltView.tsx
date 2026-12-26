import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Color, type Group, type Mesh, type MeshStandardMaterial } from 'three';
import { glowAt } from '@/engine/rendering/glow';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { getMaterial } from '@/materials/catalog';
import { useWorldStore } from '@/state/worldStore';

/** Lingotes y charcos que se dibujan a la vez. */
const MOST = 32;
/** m de grosor de un charco de agua. */
const WATER_FILM = 0.002;
const slots = Array.from({ length: MOST }, (_, i) => i);
const own = new Color();

/** El metal que ha perdido su forma, líquido o ya frío, y el agua del hielo derretido. */
export function MeltView({ runtime }: { runtime: GameRuntime }) {
  const metals = useRef<Group>(null);
  const waters = useRef<Group>(null);

  useFrame(() => {
    if (!metals.current || !waters.current) return;
    const { entities } = useWorldStore.getState().world;
    let used = 0;
    for (const [id, { radius, height }] of runtime.castings) {
      const mesh = metals.current.children[used] as Mesh | undefined;
      const entity = entities[id];
      const pose = runtime.poseOf(id);
      if (!mesh || !entity || !pose) continue;
      used++;
      mesh.position.set(...pose.position);
      mesh.quaternion.set(...pose.rotation);
      mesh.scale.set(radius, height, radius);
      const { color, roughness, metalness } = getMaterial(entity.materialId).visual;
      const material = mesh.material as MeshStandardMaterial;
      const celsius = runtime.glowOf(id);
      const glow = glowAt(celsius);
      // Líquido brilla como un espejo; al enfriarse queda mate.
      material.roughness = 0.08 + (1 - (runtime.meltOf(entity)?.melted ?? 0)) * roughness;
      material.metalness = metalness;
      material.color
        .copy(own.set(color))
        .multiplyScalar(glow ? Math.max(0.1, 1 - glow.strength) : 1);
      material.emissive.setRGB(...(glow?.color ?? [0, 0, 0]));
      material.emissiveIntensity = glow?.strength ?? 0;
    }
    metals.current.children.forEach((mesh, i) => (mesh.visible = i < used));

    let wet = 0;
    for (const { spilt, at } of runtime.thawed) {
      const mesh = waters.current.children[wet];
      if (!mesh || spilt <= 0) continue;
      const radius = Math.sqrt(spilt / 1000 / Math.PI / WATER_FILM);
      // Cada uno algo más alto, para que dos que se tocan no parpadeen.
      mesh.position.set(at[0], at[1] + 0.001 + wet * 0.0002, at[2]);
      mesh.scale.setScalar(radius);
      wet++;
    }
    waters.current.children.forEach((mesh, i) => (mesh.visible = i < wet));
  });

  return (
    <>
      <group ref={metals}>
        {slots.map((i) => (
          <mesh key={i} visible={false} castShadow receiveShadow>
            <cylinderGeometry args={[1, 1, 1, 40]} />
            <meshStandardMaterial />
          </mesh>
        ))}
      </group>
      <group ref={waters}>
        {slots.map((i) => (
          <mesh key={i} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[1, 32]} />
            <meshStandardMaterial
              color="#9fc4d2"
              roughness={0.05}
              transparent
              opacity={0.45}
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>
    </>
  );
}
