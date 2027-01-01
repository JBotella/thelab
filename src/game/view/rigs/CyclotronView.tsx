import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, type Mesh, type MeshStandardMaterial } from 'three';
import { sound } from '@/engine/audio/SoundEngine';
import { CYCLOTRON } from '@/game/level/cyclotron';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { heardAt } from '../heardAt';
import { Trail } from './trail';

const { x: X, y: Y, z: Z, radius: RADIUS, target: TARGET } = CYCLOTRON;
const COLORS = ['#7fe3ff', '#8dffb0', '#ffb86b'] as const;

/** Visto desde su centro y de cara al sur; luego se gira entero, como el imán. Las dos mitades huecas, la espiral que dibujan las partículas y el blanco. */
export function CyclotronView({ runtime }: { runtime: GameRuntime }) {
  const trail = useMemo(() => new Trail(1200 * 24 + 2), []);
  useEffect(() => () => trail.dispose(), [trail]);
  const halves = useRef<(MeshStandardMaterial | null)[]>([]);
  const spark = useRef<Mesh>(null);
  const glow = useRef<MeshStandardMaterial>(null);
  const seen = useRef({ shots: 0, hit: false });

  useFrame(({ camera }) => {
    const rig = runtime.rigs.cyclotron;
    const was = seen.current;
    if (rig.shots !== was.shots) {
      was.shots = rig.shots;
      const last = rig.path.at(-1);
      const beam = last && [...rig.path, [TARGET, -RADIUS] as const];
      trail.draw(beam ?? [], COLORS[['P', 'D', 'a'].indexOf(rig.projectile.name[0]!)] ?? COLORS[2]);
    }
    const isOn = rig.age !== null;
    const length = rig.path.length;
    const shown = Math.floor(rig.progress * length);
    trail.show(!isOn ? null : rig.hasHit ? length + 1 : shown);
    const volts = rig.voltage;
    halves.current.forEach((half, i) => {
      const pull = Math.max(0, i === 0 ? volts : -volts);
      half?.emissive.setRGB(0.9 * pull, 0.28 * pull, 0.05 * pull);
    });
    if (spark.current) {
      const at = rig.path[Math.min(length - 1, shown)];
      spark.current.visible = isOn && at !== undefined && rig.progress < 1;
      if (at) spark.current.position.set(at[0], Y, at[1]);
    }
    if (glow.current) glow.current.emissiveIntensity = rig.hasHit ? 3 : 0;
    if (rig.hasHit && !was.hit) {
      const { away, isWalled } = heardAt([X - TARGET, Y, Z], camera.position.toArray());
      sound.crackle((isWalled ? 0.1 : 0.6) / (1 + (away / 5) ** 2));
    }
    was.hit = rig.hasHit;
  });

  return (
    <group position={[X, 0, Z]} rotation={[0, Math.PI, 0]}>
      {[0, 1].map((i) => (
        <group
          key={i}
          position={[i === 0 ? 0.03 : -0.03, Y - 0.075, 0]}
          rotation={[0, i * Math.PI, 0]}
        >
          <mesh receiveShadow>
            <cylinderGeometry
              args={[RADIUS + 0.04, RADIUS + 0.04, 0.03, 48, 1, false, 0, Math.PI]}
            />
            <meshStandardMaterial
              ref={(one) => {
                halves.current[i] = one;
              }}
              color="#b8703f"
              roughness={0.35}
              metalness={0.75}
            />
          </mesh>
          <mesh position={[0, 0.07, 0]}>
            <cylinderGeometry
              args={[RADIUS + 0.06, RADIUS + 0.06, 0.16, 48, 1, true, 0, Math.PI]}
            />
            <meshStandardMaterial color="#d99a68" roughness={0.3} metalness={0.7} side={2} />
          </mesh>
        </group>
      ))}
      <primitive object={trail.line} position={[0, Y, 0]} />
      <mesh ref={spark}>
        <sphereGeometry args={[0.018, 12, 8]} />
        <meshBasicMaterial color="#ffffff" blending={AdditiveBlending} toneMapped={false} />
      </mesh>
      <mesh position={[TARGET + 0.03, Y, -RADIUS]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.1, 0.1, 0.04, 24]} />
        <meshStandardMaterial
          ref={glow}
          color="#dfe6e8"
          roughness={0.3}
          metalness={0.6}
          emissive="#6fe0ff"
          emissiveIntensity={0}
        />
      </mesh>
    </group>
  );
}
