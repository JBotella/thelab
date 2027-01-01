import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  Matrix4,
  Quaternion,
  Vector3,
  Euler,
  type Group,
  type InstancedMesh,
  type Mesh,
} from 'three';
import { sound } from '@/engine/audio/SoundEngine';
import { BASEMENT } from '@/game/level/dimensions';
import { SHOCK_TUBE, SHOCK_TUBE_PANES } from '@/game/level/shockTube';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { heardAt } from '../heardAt';
import { Panes } from './Panes';
import { PressurePaint } from './pressurePaint';

const { floor: FLOOR } = BASEMENT;
const { y: Y, z: Z, from: FROM, membrane: MEMBRANE, mouth: MOUTH, half: HALF } = SHOCK_TUBE;
/** x de la cara del blanco. */
const AT = MOUTH + 0.14;
const [ROWS, COLUMNS] = [9, 9];
const PIECES = ROWS * COLUMNS;
const SIDE = 0.94;
const [matrix, place, turn, size, spin] = [
  new Matrix4(),
  new Vector3(),
  new Quaternion(),
  new Vector3(1, 1, 1),
  new Euler(),
];
const noise = (i: number) => (Math.abs(Math.sin(i * 78.2 + 4.3) * 15731.743) % 1) * 2 - 1;
const PANELS = [
  { looks: 'window', color: '#bfe3ee', thick: 0.012, opacity: 0.45, heavy: 1 },
  { looks: 'laminated', color: '#a5d8c8', thick: 0.02, opacity: 0.5, heavy: 1 },
  { looks: 'bricks', color: '#a8593c', thick: 0.11, opacity: 1, heavy: 0.45 },
] as const;

/** El aire del tubo pintado según su presión, la membrana y lo que recibe el golpe. */
export function ShockView({ runtime }: { runtime: GameRuntime }) {
  const paint = useMemo(() => new PressurePaint(500), []);
  useEffect(() => () => paint.dispose(), [paint]);
  const air = useRef<Mesh>(null);
  const membrane = useRef<Mesh>(null);
  const panels = useRef<(InstancedMesh | null)[]>([]);
  const person = useRef<Group>(null);
  const seen = useRef({ shots: 0, broken: false });

  useFrame(({ camera }) => {
    const rig = runtime.rigs.shockTube;
    const { tube, subject, broken, harm, peak } = rig;
    if (air.current) air.current.visible = tube !== null;
    if (tube && rig.watches(runtime.eye)) paint.draw(tube);
    if (membrane.current) membrane.current.visible = tube === null;
    const after = broken ?? 0;
    const isHeld = subject.looks === 'laminated' && harm < 2;
    panels.current.forEach((mesh, k) => {
      const panel = PANELS[k]!;
      if (!mesh) return;
      mesh.visible = panel.looks === subject.looks;
      if (!mesh.visible) return;
      const push = Math.min(5, 0.8 + peak / 25) * panel.heavy;
      for (let i = 0; i < PIECES; i++) {
        const [row, column] = [Math.floor(i / COLUMNS), i % COLUMNS];
        const y = ((row + 0.5) / ROWS - 0.5) * SIDE;
        const z = ((column + 0.5) / COLUMNS - 0.5) * SIDE;
        if (broken === null) matrix.makeTranslation(AT, Y + y, Z + z);
        else if (isHeld) {
          // Abombado y lleno de grietas, pero entero.
          const swell = 0.12 * Math.cos((y / SIDE) * Math.PI) * Math.cos((z / SIDE) * Math.PI);
          const open = Math.min(1, after * 4);
          spin.set(0, noise(i) * 0.12 * open, noise(i + 90) * 0.12 * open);
          place.set(AT + swell * open, Y + y, Z + z);
          matrix.compose(place, turn.setFromEuler(spin), size);
        } else {
          const fast = push * (0.7 + 0.3 * Math.abs(noise(i + 40)));
          const fall = Math.sqrt((2 * (Y + y - FLOOR - 0.03)) / 9.81);
          const t = Math.min(after, fall);
          // Contra la pared del fondo ya no sigue.
          const x = Math.min(AT + fast * t, 5.68 - 0.05 * Math.abs(noise(i + 7)));
          const low = after >= fall ? 1 : 0;
          spin.set(
            noise(i + 11) * 5 * t,
            noise(i + 23) * 5 * t,
            low ? Math.PI / 2 : noise(i + 31) * 6 * t,
          );
          if (low) spin.x = 0;
          place.set(
            x,
            Math.max(FLOOR + 0.012 + 0.0009 * i, Y + y - 4.905 * t * t),
            Z + z + noise(i + 60) * 0.25 * t,
          );
          place.z = Math.min(Z + 0.85, Math.max(Z - 0.85, place.z));
          matrix.compose(place, turn.setFromEuler(spin), size);
        }
        mesh.setMatrixAt(i, matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    });
    if (person.current) {
      person.current.visible = subject.looks === 'person';
      // Con la onda fuerte, cae de espaldas.
      const fall = harm >= 2 ? Math.min(1, after * 1.6) ** 2 : 0;
      const sway = harm === 1 ? 0.12 * Math.exp(-after * 2) * Math.sin(after * 9) : 0;
      person.current.rotation.z = -fall * 1.45 - sway;
      person.current.position.y = FLOOR + 0.14 * fall;
    }
    const was = seen.current;
    const { away, isWalled } = heardAt([MOUTH, Y, Z], camera.position.toArray());
    const near = (isWalled ? 0.15 : 1) / (1 + (away / 6) ** 2);
    if (rig.shots > was.shots) sound.pop(0.8 * near);
    was.shots = rig.shots;
    const isBroken = broken !== null;
    if (isBroken && !was.broken) {
      sound.boom(Math.min(1, 0.3 + peak / 300) * near);
      if (subject.looks === 'window' || subject.looks === 'laminated') sound.shatter(near);
      else if (subject.looks === 'bricks') sound.impact('hard', near);
    }
    was.broken = isBroken;
  });

  return (
    <>
      <Panes panes={SHOCK_TUBE_PANES} />
      <mesh ref={air} position={[(MEMBRANE + MOUTH) / 2, Y, Z + HALF - 0.05]}>
        <planeGeometry args={[MOUTH - MEMBRANE - 0.1, HALF * 2 - 0.01]} />
        <meshBasicMaterial map={paint.texture} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={membrane} position={[MEMBRANE + 0.056, Y, Z]}>
        <boxGeometry args={[0.008, HALF * 2, HALF * 2]} />
        <meshStandardMaterial color="#d9b25a" roughness={0.3} metalness={0.7} />
      </mesh>
      {PANELS.map(({ looks, color, thick, opacity }, i) => (
        <instancedMesh
          key={looks}
          ref={(one) => {
            panels.current[i] = one;
          }}
          args={[undefined, undefined, PIECES]}
          frustumCulled={false}
          castShadow={opacity === 1}
        >
          <boxGeometry
            args={[
              thick,
              SIDE / ROWS - (i === 2 ? 0.006 : 0.0005),
              SIDE / COLUMNS - (i === 2 ? 0.006 : 0.0005),
            ]}
          />
          <meshStandardMaterial
            color={color}
            roughness={opacity === 1 ? 0.9 : 0.08}
            transparent={opacity < 1}
            opacity={opacity}
          />
        </instancedMesh>
      ))}
      <group ref={person} position={[AT + 0.08, FLOOR, Z]} scale={0.95}>
        {[-0.1, 0.1].map((z) => (
          <mesh key={z} position={[0, 0.43, z]} castShadow>
            <capsuleGeometry args={[0.075, 0.7, 6, 12]} />
            <meshStandardMaterial color="#d8b04a" roughness={0.7} />
          </mesh>
        ))}
        <mesh position={[0, 1.13, 0]} scale={[0.72, 1, 1]} castShadow>
          <capsuleGeometry args={[0.19, 0.36, 8, 18]} />
          <meshStandardMaterial color="#e0b94f" roughness={0.7} />
        </mesh>
        {[-0.27, 0.27].map((z) => (
          <mesh key={z} position={[0, 1.08, z]} castShadow>
            <capsuleGeometry args={[0.05, 0.56, 6, 12]} />
            <meshStandardMaterial color="#d8b04a" roughness={0.7} />
          </mesh>
        ))}
        <mesh position={[0, 1.62, 0]} castShadow>
          <sphereGeometry args={[0.115, 22, 16]} />
          <meshStandardMaterial color="#e0b94f" roughness={0.7} />
        </mesh>
      </group>
      <mesh position={[FROM - 0.02, Y, Z]} rotation={[0, -Math.PI / 2, 0]}>
        <circleGeometry args={[0.2, 24]} />
        <meshStandardMaterial color="#c8d0d4" roughness={0.3} metalness={0.8} />
      </mesh>
    </>
  );
}
