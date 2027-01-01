import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  Matrix4,
  type Group,
  type InstancedMesh,
  type Mesh,
  type MeshBasicMaterial,
} from 'three';
import { sound } from '@/engine/audio/SoundEngine';
import { GAS_GUN, GAS_GUN_PANES } from '@/game/level/gasGun';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { SLOWED, TARGETS } from '@/game/runtime/rigs/GasGun';
import { heardAt } from '../heardAt';
import { GasGunScreen } from './GasGunScreen';
import { Panes } from './Panes';

const { y: Y, z: Z, muzzle: MUZZLE, target: TARGET } = GAS_GUN;
const DUST = 220;
/** m de lado de las chapas. */
const PLATE = 0.62;
const matrix = new Matrix4();
/** Números fijos entre 0 y 1: la nube sale igual cada vez. */
const noise = (i: number) => Math.abs(Math.sin(i * 127.1 + 11.7) * 43758.5453) % 1;

/** Las chapas, el agujero o el cráter de cada una y la nube que sale, a cámara muy lenta. */
export function GasGunView({ runtime }: { runtime: GameRuntime }) {
  const sets = useRef<(Group | null)[]>([]);
  const front = useRef<Mesh>(null);
  const back = useRef<Mesh>(null);
  const exit = useRef<Mesh>(null);
  const ball = useRef<Mesh>(null);
  const flash = useRef<Mesh>(null);
  const dust = useRef<InstancedMesh>(null);
  const seen = useRef({ shots: 0, hit: false });
  const grains = useMemo(
    () =>
      Array.from({ length: DUST }, (_, i) => {
        const angle = noise(i) * Math.PI * 2;
        const wide = Math.sqrt(noise(i + 500)) * 0.42;
        return {
          y: Math.cos(angle) * wide,
          z: Math.sin(angle) * wide,
          fast: 0.55 + 0.45 * noise(i + 900),
          size: 0.0015 + 0.004 * noise(i + 1300) ** 3,
        };
      }),
    [],
  );

  useFrame(({ camera }) => {
    const rig = runtime.rigs.gasGun;
    const { age, shot, target, ball: wide } = rig;
    const index = TARGETS.indexOf(target);
    sets.current.forEach((set, i) => {
      if (set) set.visible = i === index;
    });
    const { shield } = target;
    const gap = shield.gap ?? 0;
    const time = Math.max(0, age ?? 0) * SLOWED;
    const speed = shot?.speed ?? 0;
    const isHit = rig.hasHit;
    const reached = time * speed >= gap;
    const isHoled = shot?.hit.damage === 'holed';
    // El agujero de la primera chapa es algo más ancho que la bolita.
    if (front.current) {
      front.current.visible = isHit;
      const deep = shot?.hit.crater;
      front.current.scale.setScalar(Math.max(wide * (gap ? 1.1 : 0), deep ?? 0) + 0.002);
    }
    if (back.current) {
      back.current.visible = isHit && gap > 0 && reached;
      back.current.scale.setScalar(isHoled ? wide * 1.6 : 0.05);
      (back.current.material as MeshBasicMaterial).opacity = isHoled ? 1 : 0.35;
    }
    if (exit.current) {
      exit.current.visible = isHit && isHoled && reached;
      exit.current.position.x = TARGET + gap + shield.wall + 0.0015;
      exit.current.scale.setScalar(wide * 1.7 + 0.002);
    }
    if (ball.current) {
      // Hasta que toca no da tiempo a verla: un trazo.
      ball.current.visible = age !== null && age < 0 && age > -0.05;
    }
    if (flash.current) {
      const glow = isHit ? Math.exp(-(age ?? 0) * 3) : 0;
      flash.current.visible = glow > 0.02;
      flash.current.scale.setScalar((0.02 + 0.5 * wide * 10) * (1.4 - 0.4 * glow));
      (flash.current.material as MeshBasicMaterial).opacity = glow;
    }
    const mesh = dust.current;
    if (mesh) {
      const isCloud = isHit && (gap > 0 || isHoled);
      mesh.visible = isCloud;
      if (isCloud) {
        const start = TARGET + (gap ? 0.001 : shield.wall);
        // Con dos chapas la segunda la para, salvo que la atraviese.
        const wall = TARGET + gap - 0.01;
        // Cuanto más deprisa, más se abre: por debajo de 3 km/s llega casi entera.
        const open = Math.min(1, Math.max(0.06, (speed - 2500) / 4000));
        grains.forEach((grain, i) => {
          const gone = time * speed * grain.fast;
          let x = start + gone;
          const pass = isHoled && i % 4 === 0;
          if (gap && !pass) x = Math.min(x, wall);
          x = Math.min(x, -2.62);
          const along = x - start;
          const size = grain.size * (0.6 + wide * 130);
          matrix.makeScale(size, size, size);
          matrix.setPosition(x, Y + grain.y * along * open, Z + grain.z * along * open);
          mesh.setMatrixAt(i, matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    const was = seen.current;
    const { away, isWalled } = heardAt([MUZZLE, Y, Z], camera.position.toArray());
    const near = (isWalled ? 0.15 : 1) / (1 + (away / 6) ** 2);
    if (isHit && !was.hit) {
      sound.boom(0.8 * near);
      sound.impact('metal', near);
    }
    was.hit = isHit;
  });

  return (
    <>
      <Panes panes={GAS_GUN_PANES} />
      <GasGunScreen runtime={runtime} />
      {TARGETS.map(({ name, shield: { bumper, gap = 0, wall } }, i) => (
        <group
          key={name}
          ref={(one) => {
            sets.current[i] = one;
          }}
        >
          {bumper !== undefined && (
            <mesh position={[TARGET + bumper / 2, Y, Z]} castShadow>
              <boxGeometry args={[bumper, PLATE, PLATE]} />
              <meshStandardMaterial color="#c3ccd1" roughness={0.35} metalness={0.8} />
            </mesh>
          )}
          <mesh position={[TARGET + gap + wall / 2, Y, Z]} castShadow>
            <boxGeometry args={[wall, PLATE, PLATE]} />
            <meshStandardMaterial color="#98a4aa" roughness={0.4} metalness={0.8} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[TARGET + gap / 2, Y - 0.42, Z + side * 0.22]}>
              <boxGeometry args={[gap + 0.14, 0.2, 0.05]} />
              <meshStandardMaterial color="#39434a" roughness={0.6} metalness={0.4} />
            </mesh>
          ))}
        </group>
      ))}
      {(
        [
          [front, TARGET - 0.0015],
          [back, TARGET + 0.1 - 0.0015],
          [exit, TARGET],
        ] as const
      ).map(([ref, x], i) => (
        <mesh
          key={i}
          ref={ref}
          position={[x, Y, Z]}
          rotation={[0, i === 2 ? Math.PI / 2 : -Math.PI / 2, 0]}
        >
          <circleGeometry args={[1, 24]} />
          <meshBasicMaterial color="#08090a" transparent />
        </mesh>
      ))}
      <mesh ref={ball} position={[(MUZZLE + TARGET) / 2, Y, Z]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.004, 0.004, TARGET - MUZZLE, 8]} />
        <meshBasicMaterial color="#ffd9a0" toneMapped={false} />
      </mesh>
      <mesh ref={flash} position={[TARGET, Y, Z]}>
        <sphereGeometry args={[1, 20, 14]} />
        <meshBasicMaterial
          color="#bfe6ff"
          transparent
          blending={AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <instancedMesh ref={dust} args={[undefined, undefined, DUST]} frustumCulled={false}>
        <sphereGeometry args={[1, 6, 5]} />
        <meshBasicMaterial color="#ffb46a" toneMapped={false} />
      </instancedMesh>
    </>
  );
}
