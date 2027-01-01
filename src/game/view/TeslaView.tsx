import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  CylinderGeometry,
  Matrix4,
  Quaternion,
  Vector3,
  type Group,
  type InstancedMesh,
  type MeshStandardMaterial,
} from 'three';
import type { Vec3 } from '@/core/math';
import { sound } from '@/engine/audio/SoundEngine';
import { COIL, isInCage, ROD, rodTip, TUBES, watchesTesla } from '@/game/level/tesla';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { isExploring, useSessionStore } from '@/state/sessionStore';
import { tellShock, useTesla } from '@/state/tesla';
import { heardAt } from './heardAt';

/** Trozos de cada rayo, y ramas que le salen. */
const STEPS = 16;
const BRANCHES = 3;
const TWIGS = 5;
const EACH = STEPS + BRANCHES * TWIGS;
const MOST = 6;
const INTERVAL = 0.1;
/** V/m con los que un tubo fluorescente ya luce del todo. */
const LIGHTS = 18e3;
/** s entre avisos de que ha dado a quien juega. */
const WARNS = 5;
const WORLD: Vec3 = [COIL.x, COIL.y, COIL.z];

const UP = new Vector3(0, 1, 0);
const [a, b, way, spot, side, size] = Array.from({ length: 6 }, () => new Vector3()) as [
  Vector3,
  Vector3,
  Vector3,
  Vector3,
  Vector3,
  Vector3,
];
const turn = new Quaternion();
const matrix = new Matrix4();
const jitter = (most: number) => (Math.random() - 0.5) * 2 * most;

/** La bobina de Tesla: el anillo, los rayos, la varilla de tierra y los tubos que lucen solos. */
export function TeslaView({ runtime }: { runtime: GameRuntime }) {
  const cores = useRef<InstancedMesh>(null);
  const glows = useRef<InstancedMesh>(null);
  const rod = useRef<Group>(null);
  const tubes = useRef<(MeshStandardMaterial | null)[]>([]);
  const shape = useMemo(() => new CylinderGeometry(1, 1, 1, 6, 1, true), []);
  useEffect(() => () => shape.dispose(), [shape]);
  const wait = useRef(0);
  const known = useRef({ drawn: -1, shocks: 0, warned: -Infinity });

  useFrame(({ camera, clock }, delta) => {
    const { tesla } = runtime;
    const near = watchesTesla(runtime.eye);
    if (near !== useTesla.getState().isNear) useTesla.setState({ isNear: near });
    const was = known.current;
    if (tesla.shocks !== was.shocks) {
      was.shocks = tesla.shocks;
      if (clock.elapsedTime - was.warned > WARNS) {
        was.warned = clock.elapsedTime;
        tellShock();
      }
    }
    wait.current += delta;
    if (near && wait.current > INTERVAL) {
      wait.current = 0;
      const { isOn, hasMusic, power, reach, volts } = tesla;
      useTesla.setState({
        ...{ isOn, hasMusic, power, reach, volts },
        gap: ROD.gaps[tesla.rod]!,
        field: tesla.fieldIn(runtime.eye),
        isSafe: isInCage(runtime.eye),
        last: tesla.arcs.at(-1)?.hit ?? null,
      });
    }

    const session = useSessionStore.getState();
    const isHeard = isExploring(session) || session.mode === 'build';
    const place = heardAt(WORLD, camera.position.toArray());
    const level = (place.isWalled ? 0.2 : 1) / (1 + (place.away / 9) ** 2);
    sound.setArc(
      isHeard && tesla.pitch > 0 ? level * (0.45 + 0.05 * tesla.power) : 0,
      tesla.pitch || 100,
    );

    rod.current?.position.set(...rodTip(ROD.gaps[tesla.rod]!));
    TUBES.forEach((at, i) => {
      const tube = tubes.current[i];
      if (!tube) return;
      const lit = Math.min(1, tesla.fieldIn(at) / LIGHTS) ** 2;
      tube.emissiveIntensity = lit * 1.9 * (tesla.pitch > 0 ? 0.85 + 0.15 * Math.random() : 0);
    });

    // Los rayos solo cambian cuando salta otro.
    const newest = tesla.arcs.at(-1)?.key ?? -1;
    if (!cores.current || !glows.current || (newest === was.drawn && tesla.arcs.length > 0)) return;
    was.drawn = newest;
    let n = 0;
    const draw = (thick: number) => {
      way.subVectors(b, a);
      const long = way.length();
      if (long < 1e-4) return;
      spot.copy(a).addScaledVector(way, 0.5);
      turn.setFromUnitVectors(UP, way.divideScalar(long));
      cores.current!.setMatrixAt(n, matrix.compose(spot, turn, size.set(thick, long, thick)));
      const wide = thick * 5;
      glows.current!.setMatrixAt(n, matrix.compose(spot, turn, size.set(wide, long * 1.1, wide)));
      n++;
    };
    for (const arc of tesla.arcs.slice(-MOST)) {
      const from = new Vector3(...arc.from);
      const to = new Vector3(...arc.to);
      const far = from.distanceTo(to);
      const path = Array.from({ length: STEPS + 1 }, (_, i) => {
        const share = i / STEPS;
        // Quieto en los extremos y suelto por el medio, subiendo un poco como el aire caliente.
        const loose = Math.sin(share * Math.PI) ** 0.6 * far * 0.055;
        return from
          .clone()
          .lerp(to, share)
          .add(side.set(jitter(loose), jitter(loose) + loose * 0.9, jitter(loose)));
      });
      for (let i = 0; i < STEPS; i++) {
        a.copy(path[i]!);
        b.copy(path[i + 1]!);
        draw(arc.hit ? 0.011 : 0.011 * (1 - i / STEPS) + 0.002);
      }
      for (let k = 0; k < BRANCHES; k++) {
        a.copy(path[2 + Math.floor(Math.random() * (STEPS - 4))]!);
        const heads = side
          .subVectors(to, from)
          .normalize()
          .add(spot.set(jitter(1), jitter(1), jitter(1)))
          .multiplyScalar((far * (0.1 + 0.15 * Math.random())) / TWIGS)
          .clone();
        for (let i = 0; i < TWIGS; i++) {
          b.copy(a)
            .add(heads)
            .add(spot.set(jitter(0.05), jitter(0.05), jitter(0.05)));
          const next = b.clone();
          draw(0.006 * (1 - i / TWIGS) + 0.001);
          a.copy(next);
        }
      }
    }
    for (const mesh of [cores.current, glows.current]) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
  });
  useEffect(() => () => sound.setArc(0, 100), []);

  return (
    <>
      <mesh position={[COIL.x, COIL.y, COIL.z]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[COIL.radius - 0.2, 0.2, 24, 64]} />
        <meshStandardMaterial color="#dfe5e8" roughness={0.18} metalness={0.95} />
      </mesh>
      <mesh position={[COIL.x, COIL.y, COIL.z]}>
        <cylinderGeometry args={[COIL.radius - 0.24, COIL.radius - 0.24, 0.04, 48]} />
        <meshStandardMaterial color="#c9d1d5" roughness={0.3} metalness={0.9} />
      </mesh>
      <group ref={rod}>
        <mesh castShadow>
          <sphereGeometry args={[0.07, 24, 16]} />
          <meshStandardMaterial color="#d8a23a" roughness={0.25} metalness={0.9} />
        </mesh>
        <mesh position={[0, -ROD.y / 2, 0]} castShadow>
          <cylinderGeometry args={[0.025, 0.025, ROD.y, 12]} />
          <meshStandardMaterial color="#aab3b8" roughness={0.3} metalness={0.8} />
        </mesh>
        <mesh position={[0, 0.05 - ROD.y, 0]}>
          <cylinderGeometry args={[0.26, 0.3, 0.1, 32]} />
          <meshStandardMaterial color="#e76624" roughness={0.6} />
        </mesh>
      </group>
      {TUBES.map((at, i) => (
        <mesh key={at[0]} position={at}>
          <cylinderGeometry args={[0.03, 0.03, 1.26, 16]} />
          <meshStandardMaterial
            ref={(one) => void (tubes.current[i] = one)}
            color="#7d878b"
            emissive="#dff1ff"
            emissiveIntensity={0}
            roughness={0.3}
          />
        </mesh>
      ))}
      <instancedMesh ref={cores} args={[shape, undefined, MOST * EACH]} frustumCulled={false}>
        <meshBasicMaterial color="#f3edff" toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={glows} args={[shape, undefined, MOST * EACH]} frustumCulled={false}>
        <meshBasicMaterial
          color="#6d5cff"
          transparent
          opacity={0.28}
          blending={AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </instancedMesh>
    </>
  );
}
