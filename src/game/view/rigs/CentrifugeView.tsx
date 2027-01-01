import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group, Mesh } from 'three';
import { sound } from '@/engine/audio/SoundEngine';
import { CENTRIFUGE } from '@/game/level/centrifuge';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { heardAt } from '../heardAt';

const { x: X, y: Y, z: Z, arm: ARM, drop: DROP } = CENTRIFUGE;
/** Medio ancho de la cabina. */
const HALF = 0.52;

/** Alguien sentado, con los pies en el suelo de la cabina. El origen, en el asiento. */
function Sitter({ suit }: { suit: string }) {
  return (
    <>
      <mesh position={[0, 0.32, 0.05]} castShadow>
        <capsuleGeometry args={[0.15, 0.34, 6, 14]} />
        <meshStandardMaterial color={suit} roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.72, 0.02]} castShadow>
        <sphereGeometry args={[0.115, 20, 14]} />
        <meshStandardMaterial color="#c98f6b" roughness={0.7} />
      </mesh>
      {[-0.09, 0.09].map((x) => (
        <group key={x}>
          <mesh position={[x, 0.06, -0.18]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <capsuleGeometry args={[0.07, 0.34, 4, 10]} />
            <meshStandardMaterial color={suit} roughness={0.8} />
          </mesh>
          <mesh position={[x, -0.2, -0.38]} castShadow>
            <capsuleGeometry args={[0.055, 0.34, 4, 10]} />
            <meshStandardMaterial color={suit} roughness={0.8} />
          </mesh>
          <mesh position={[x * 2.2, 0.32, -0.08]} rotation={[0.9, 0, 0]} castShadow>
            <capsuleGeometry args={[0.045, 0.34, 4, 10]} />
            <meshStandardMaterial color={suit} roughness={0.8} />
          </mesh>
        </group>
      ))}
    </>
  );
}

/** El brazo que gira, la cabina que se levanta y lo que lleva dentro. */
export function CentrifugeView({ runtime }: { runtime: GameRuntime }) {
  const arm = useRef<Group>(null);
  const cabin = useRef<Group>(null);
  const people = useRef<(Group | null)[]>([]);
  const jelly = useRef<Group>(null);
  const melon = useRef<Mesh>(null);
  const egg = useRef<Mesh>(null);
  const mess = useRef<Mesh>(null);
  const wasBroken = useRef(false);

  useFrame(({ camera }) => {
    const rig = runtime.rigs.centrifuge;
    if (arm.current) arm.current.rotation.y = rig.armAt(runtime.blend);
    if (cabin.current) {
      const { position, rotation } = rig.cabinAt(runtime.blend);
      cabin.current.position.set(...position);
      cabin.current.quaternion.set(...rotation);
    }
    const { looks, person } = rig.cargo;
    people.current.forEach((one, i) => {
      if (one)
        one.visible = looks === 'person' && !rig.isAboard && person!.faints > 7 === (i === 1);
    });
    const heavy = rig.g;
    if (jelly.current) {
      jelly.current.visible = looks === 'jelly';
      // Aplastado por su propio peso: lo que baja, lo ensancha.
      const flat = rig.isBroken ? 0.12 : Math.max(0.5, 1.12 - 0.12 * heavy);
      const wide = Math.min(1.9, 1 / Math.sqrt(flat));
      jelly.current.scale.set(wide, flat, wide);
    }
    if (melon.current) melon.current.visible = looks === 'melon' && !rig.isBroken;
    if (egg.current) egg.current.visible = looks === 'egg' && !rig.isBroken;
    if (mess.current) {
      mess.current.visible = rig.isBroken && looks !== 'jelly';
      mess.current.scale.setScalar(looks === 'melon' ? 1 : 0.28);
    }
    if (rig.isBroken && !wasBroken.current) {
      const { away, isWalled } = heardAt([X, 1, Z], camera.position.toArray());
      sound.impact('soft', (isWalled ? 0.2 : 1) / (1 + (away / 7) ** 2));
    }
    wasBroken.current = rig.isBroken;
  });

  return (
    <>
      <group ref={arm} position={[X, Y, Z]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.34, 0.34, 0.6, 28]} />
          <meshStandardMaterial color="#39434a" roughness={0.45} metalness={0.6} />
        </mesh>
        {[-0.62, 0.62].map((z) => (
          <mesh key={z} position={[ARM / 2 + 0.05, 0, z]} castShadow>
            <boxGeometry args={[ARM + 0.25, 0.2, 0.1]} />
            <meshStandardMaterial color="#e76624" roughness={0.45} metalness={0.25} />
          </mesh>
        ))}
        <mesh position={[0, 0, 0]} castShadow>
          <boxGeometry args={[0.3, 0.2, 1.34]} />
          <meshStandardMaterial color="#e76624" roughness={0.45} metalness={0.25} />
        </mesh>
        <mesh position={[-0.9, 0, 0]} castShadow>
          <boxGeometry args={[1.5, 0.22, 0.4]} />
          <meshStandardMaterial color="#e76624" roughness={0.45} metalness={0.25} />
        </mesh>
        <mesh position={[-1.75, 0, 0]} castShadow>
          <boxGeometry args={[0.7, 0.9, 1]} />
          <meshStandardMaterial color="#39434a" roughness={0.6} metalness={0.5} />
        </mesh>
      </group>
      <group ref={cabin}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.06, 0.06, 1.34, 16]} />
          <meshStandardMaterial color="#c8d0d4" roughness={0.3} metalness={0.85} />
        </mesh>
        <mesh position={[0, -DROP, 0]} castShadow receiveShadow>
          <boxGeometry args={[HALF * 2, 0.06, HALF * 2]} />
          <meshStandardMaterial color="#59636a" roughness={0.6} metalness={0.5} />
        </mesh>
        {/* A los lados: delante taparían la vista a quien va dentro. */}
        {[-1, 1].flatMap((side) =>
          [-1, 1].map((x) => (
            <mesh
              key={`${side}${x}`}
              position={[x * (HALF - 0.02), -DROP / 2, side * (HALF - 0.01)]}
              castShadow
            >
              <boxGeometry args={[0.05, DROP, 0.05]} />
              <meshStandardMaterial color="#006170" roughness={0.5} metalness={0.3} />
            </mesh>
          )),
        )}
        {[-1, 1].map((side) => (
          <mesh key={side} position={[0, 0, side * (HALF - 0.01)]}>
            <boxGeometry args={[HALF * 2, 0.06, 0.05]} />
            <meshStandardMaterial color="#006170" roughness={0.5} metalness={0.3} />
          </mesh>
        ))}
        {[-1, 1].flatMap((x) =>
          [-1, 1].map((z) => (
            <mesh key={`${x}${z}`} position={[x * (HALF - 0.02), -DROP + 0.3, z * (HALF - 0.02)]}>
              <boxGeometry args={[0.03, 0.6, 0.03]} />
              <meshStandardMaterial color="#c8d0d4" roughness={0.35} metalness={0.8} />
            </mesh>
          )),
        )}
        {[-1, 1].map((x) => (
          <mesh key={x} position={[x * (HALF - 0.02), -DROP + 0.6, 0]}>
            <boxGeometry args={[0.03, 0.03, HALF * 2 - 0.04]} />
            <meshStandardMaterial color="#c8d0d4" roughness={0.35} metalness={0.8} />
          </mesh>
        ))}
        <mesh position={[0, -DROP + 0.4, 0.2]} castShadow>
          <boxGeometry args={[0.44, 0.08, 0.44]} />
          <meshStandardMaterial color="#22282b" roughness={0.8} />
        </mesh>
        <mesh position={[0, -DROP + 0.78, 0.42]} castShadow>
          <boxGeometry args={[0.44, 0.76, 0.07]} />
          <meshStandardMaterial color="#22282b" roughness={0.8} />
        </mesh>
        {(['#2f7de0', '#5b6b3c'] as const).map((suit, i) => (
          <group
            key={suit}
            ref={(one) => {
              people.current[i] = one;
            }}
            position={[0, -DROP + 0.46, 0.14]}
          >
            <Sitter suit={suit} />
          </group>
        ))}
        <group ref={jelly} position={[0, -DROP + 0.445, 0.18]}>
          <mesh position={[0, 0.07, 0]} castShadow>
            <cylinderGeometry args={[0.085, 0.13, 0.14, 28]} />
            <meshStandardMaterial color="#e8b64c" roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.142, 0]}>
            <cylinderGeometry args={[0.086, 0.09, 0.012, 28]} />
            <meshStandardMaterial color="#7a3d12" roughness={0.15} />
          </mesh>
        </group>
        <mesh ref={melon} position={[0, -DROP + 0.56, 0.18]} castShadow>
          <sphereGeometry args={[0.125, 28, 18]} />
          <meshStandardMaterial color="#2f6b2c" roughness={0.45} />
        </mesh>
        <mesh
          ref={egg}
          position={[0, -DROP + 0.472, 0.18]}
          scale={[0.022, 0.029, 0.022]}
          castShadow
        >
          <sphereGeometry args={[1, 20, 14]} />
          <meshStandardMaterial color="#e9c9a4" roughness={0.6} />
        </mesh>
        <mesh ref={mess} position={[0, -DROP + 0.452, 0.18]}>
          <cylinderGeometry args={[0.21, 0.23, 0.022, 26]} />
          <meshStandardMaterial color="#d8333c" roughness={0.3} />
        </mesh>
      </group>
    </>
  );
}
