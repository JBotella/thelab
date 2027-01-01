import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group, InstancedMesh, Mesh } from 'three';
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { GameRuntime } from '@/game/runtime/GameRuntime';

const PUFFS = 26;
const LASTS = 1.5;
const [matrix, place, turn, size] = [new Matrix4(), new Vector3(), new Quaternion(), new Vector3()];
const HIDDEN = new Matrix4().makeScale(0, 0, 0);

/** La pastilla con su caja de corcho, el peso y el vapor que va dejando. */
export function MaglevView({ runtime }: { runtime: GameRuntime }) {
  const puck = useRef<Group>(null);
  const load = useRef<Mesh>(null);
  const fog = useRef<InstancedMesh>(null);
  const puffs = useRef(
    Array.from({ length: PUFFS }, (_, i) => ({ x: 0, y: -9, z: 0, age: (i / PUFFS) * LASTS })),
  );

  useFrame((_, delta) => {
    const rig = runtime.rigs.maglev;
    const { at, heading } = rig.poseAt(runtime.blend);
    const isUnder = rig.isFlipped && rig.state !== 'fallen';
    if (puck.current) {
      puck.current.position.set(...at);
      puck.current.rotation.set(isUnder ? Math.PI : 0, isUnder ? -heading : heading, 0);
    }
    if (load.current) {
      load.current.visible = rig.load > 0;
      const wide = 0.05 * Math.cbrt(Math.max(rig.load, 0.1) / 0.5);
      load.current.scale.set(wide, wide * 1.2, wide);
      load.current.position.y = 0.055 + wide * 0.6;
    }
    const mesh = fog.current;
    if (!mesh) return;
    mesh.visible = rig.isCold;
    if (!rig.isCold) return;
    puffs.current.forEach((puff, i) => {
      puff.age += Math.min(delta, 0.05);
      if (puff.age > LASTS) {
        puff.age %= LASTS;
        const angle = i * 2.4;
        puff.x = at[0] + Math.cos(angle) * 0.07;
        puff.y = at[1] + (isUnder ? -0.03 : 0.03);
        puff.z = at[2] + Math.sin(angle) * 0.07;
      }
      // El vapor frío pesa más que el aire: se derrama hacia abajo.
      const t = puff.age / LASTS;
      place.set(
        puff.x + Math.cos(i * 2.4) * t * 0.12,
        puff.y - t * 0.22,
        puff.z + Math.sin(i * 2.4) * t * 0.12,
      );
      size.setScalar(0.025 + 0.06 * t);
      const isSeen = puff.y > -5;
      mesh.setMatrixAt(i, isSeen ? matrix.compose(place, turn, size) : HIDDEN);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <group ref={puck}>
        <mesh position={[0, 0.008, 0]} castShadow>
          <cylinderGeometry args={[0.045, 0.045, 0.014, 24]} />
          <meshStandardMaterial color="#15171a" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.034, 0]} castShadow>
          <boxGeometry args={[0.17, 0.042, 0.13]} />
          <meshStandardMaterial color="#f1f4f2" roughness={0.95} />
        </mesh>
        <mesh position={[0.06, 0.056, 0]}>
          <boxGeometry args={[0.03, 0.004, 0.1]} />
          <meshStandardMaterial color="#e76624" roughness={0.6} />
        </mesh>
        <mesh ref={load} castShadow>
          <cylinderGeometry args={[0.5, 0.5, 1, 20]} />
          <meshStandardMaterial color="#c9a24a" roughness={0.3} metalness={0.9} />
        </mesh>
      </group>
      <instancedMesh ref={fog} args={[undefined, undefined, PUFFS]} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshBasicMaterial color="#eef6f8" transparent opacity={0.13} depthWrite={false} />
      </instancedMesh>
    </>
  );
}
