import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import {
  Object3D,
  Vector3,
  type Group,
  type InstancedMesh,
  type MeshStandardMaterial,
} from 'three';
import { interiorOf } from '@/entities/interior';
import { SUBSTANCES } from '@/entities/substances';
import { mouthOf } from '@/game/runtime/HeldVessel';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';
import { toWorld } from '@/systems/electricity/terminals';

const GRAINS = 14;
/** Segundos que tarda en caer una cucharada. */
const FALL = 0.45;
const holder = new Object3D();
const ahead = new Vector3();
const right = new Vector3();

/** El frasco de un sólido en la mano, y la cucharada que cae al echarla. */
export function JarView({ runtime }: { runtime: GameRuntime }) {
  const jar = useSessionStore((state) => state.jar);
  const color = jar === null ? '#ffffff' : SUBSTANCES[jar]!.solid!.color;
  const hand = useRef<Group>(null);
  const grains = useRef<InstancedMesh>(null);

  useFrame(({ camera }) => {
    if (hand.current) {
      camera.getWorldDirection(ahead);
      right.crossVectors(ahead, camera.up).normalize();
      hand.current.position
        .copy(camera.position)
        .addScaledVector(ahead, 0.55)
        .addScaledVector(right, 0.24);
      hand.current.position.y -= 0.2;
    }
    const mesh = grains.current;
    if (!mesh) return;
    const { spoonful } = useSessionStore.getState();
    const age = spoonful ? (performance.now() - spoonful.since) / 1000 / FALL : 1;
    const vessel = spoonful && useWorldStore.getState().world.entities[spoonful.id];
    const interior = vessel && interiorOf(vessel);
    const pose = vessel && runtime.poseOf(vessel.id);
    mesh.visible = age < 1 && Boolean(interior && pose);
    if (!mesh.visible) return;
    (mesh.material as MeshStandardMaterial).color.set(
      SUBSTANCES[spoonful!.substance]!.solid!.color,
    );
    const mouth = mouthOf(interior!);
    const radius = interior!.profile.at(-1)![0];
    const drop = mouth[1] - interior!.bottom;
    const [x, y, z] = toWorld(pose!, mouth);
    for (let i = 0; i < GRAINS; i++) {
      const own = Math.min(1, Math.max(0, age * 1.5 - (i / GRAINS) * 0.5));
      const angle = i * 2.4;
      const away = radius * 0.4 * ((i % 5) / 5);
      holder.position.set(
        x + Math.cos(angle) * away,
        y + radius * 1.2 - (drop + radius * 1.2) * own * own,
        z + Math.sin(angle) * away,
      );
      holder.scale.setScalar(own > 0 && own < 1 ? radius * 0.07 : 0);
      holder.updateMatrix();
      mesh.setMatrixAt(i, holder.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      {jar !== null && (
        <group ref={hand}>
          <mesh>
            <cylinderGeometry args={[0.045, 0.045, 0.11, 24]} />
            <meshStandardMaterial color={color} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.065, 0]}>
            <cylinderGeometry args={[0.048, 0.048, 0.025, 24]} />
            <meshStandardMaterial color="#22282b" roughness={0.5} />
          </mesh>
        </group>
      )}
      <instancedMesh
        ref={grains}
        args={[undefined, undefined, GRAINS]}
        visible={false}
        frustumCulled={false}
      >
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial roughness={0.6} />
      </instancedMesh>
    </>
  );
}
