import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group, MeshStandardMaterial } from 'three';
import { IDENTITY, quatFromEuler, type Vec3 } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import type { SlidingGate } from '@/game/level/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useSessionStore } from '@/state/sessionStore';
import { ShapesMesh } from './ShapesMesh';

/** m entre alambres, medidos a lo largo de la puerta, y su grueso. */
const MESH = 0.16;
const WIRE = 0.007;
const FRAME = 0.07;

const bar = (position: Vec3, width: number, height: number): PlacedShape => ({
  shape: { kind: 'box', width, height, depth: FRAME },
  position,
  rotation: IDENTITY,
});

/** Marco con travesaños, centrado abajo en el origen. */
function frameOf({ width, height }: SlidingGate): PlacedShape[] {
  const [low, high] = [0.12, height];
  const tall = high - low;
  const posts = 5;
  return [
    bar([0, low + FRAME / 2, 0], width, FRAME),
    bar([0, high - FRAME / 2, 0], width, FRAME),
    ...Array.from({ length: posts }, (_, i) =>
      bar(
        [-width / 2 + FRAME / 2 + (i * (width - FRAME)) / (posts - 1), low + tall / 2, 0],
        FRAME,
        tall - FRAME * 2,
      ),
    ),
  ];
}

/** Alambrada: dos familias de alambres a 45°, recortadas por el marco. */
function meshOf({ width, height }: SlidingGate): PlacedShape[] {
  const [low, high] = [0.12 + FRAME, height - FRAME];
  const tall = high - low;
  const wires: PlacedShape[] = [];
  for (const lean of [-1, 1]) {
    for (let start = -width / 2 - tall; start < width / 2; start += MESH) {
      const from = Math.max(start, -width / 2);
      const to = Math.min(start + tall, width / 2);
      if (to - from < 0.02) continue;
      const along = (from + to) / 2;
      const rise = along - start;
      wires.push({
        shape: { kind: 'box', width: (to - from) * Math.SQRT2, height: WIRE, depth: WIRE },
        position: [along, lean > 0 ? low + rise : high - rise, lean * WIRE * 0.5],
        rotation: quatFromEuler(0, 0, (lean * Math.PI) / 4),
      });
    }
  }
  return wires;
}

/** Hoja corredera de la salida, y la luz que avisa de que se mueve. */
export function GateView({ gate, runtime }: { gate: SlidingGate; runtime: GameRuntime }) {
  const leaf = useRef<Group>(null);
  const beacon = useRef<MeshStandardMaterial>(null);
  const frame = useMemo(() => frameOf(gate), [gate]);
  const wires = useMemo(() => meshOf(gate), [gate]);

  useFrame(({ clock }) => {
    const { open, moving } = runtime.gate;
    // La mueve algo distinto del jugador: un coche que llega, o ella misma ante un obstáculo.
    if (open !== useSessionStore.getState().gateOpen) useSessionStore.setState({ gateOpen: open });
    if (runtime.gate.takeObstructed()) {
      useSessionStore.setState({ notice: 'Hay algo en medio de la puerta: no puede cerrarse.' });
    }
    if (leaf.current) leaf.current.position.x = gate.x + runtime.gateSlide;
    if (beacon.current) {
      beacon.current.emissiveIntensity = moving && clock.elapsedTime % 0.7 < 0.35 ? 4 : 0;
    }
  });

  return (
    <>
      <group ref={leaf} position={[gate.x, 0, gate.z]}>
        <ShapesMesh shapes={frame} materialId="lab-safety" />
        <ShapesMesh shapes={wires} materialId="steel" />
      </group>
      <mesh position={[gate.x - gate.width / 2 - 0.1, gate.height + 0.42, gate.z]}>
        <cylinderGeometry args={[0.07, 0.08, 0.16, 16]} />
        <meshStandardMaterial ref={beacon} color="#d9731a" emissive="#ff8a1f" />
      </mesh>
    </>
  );
}
