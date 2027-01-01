import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DoubleSide, ExtrudeGeometry, Shape, type Group, type Mesh } from 'three';
import { FLUME, FLUME_PANES, flumeBed } from '@/game/level/flume';
import type { Dike } from '@/game/level/flume';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import type { Thing } from '@/game/runtime/rigs/Flume';
import { Panes } from './Panes';
import { WaterRibbon } from './waterRibbon';

const { x: X, from: FROM, floor: FLOOR, wide: WIDE, high: HIGH } = FLUME;

/** Un tejado a dos aguas, o el casco de un barco, de lado. */
function profile(points: readonly (readonly [number, number])[], deep: number) {
  const outline = new Shape();
  points.forEach(([x, y], i) => (i === 0 ? outline.moveTo(x, y) : outline.lineTo(x, y)));
  const solid = new ExtrudeGeometry(outline, { depth: deep, bevelEnabled: false });
  return solid.translate(0, 0, -deep / 2).rotateY(-Math.PI / 2);
}

function House({ size: [long, high, wide], color }: Thing) {
  const roof = useMemo(
    () =>
      profile(
        [
          [-long / 2 - 0.04, high * 0.66],
          [long / 2 + 0.04, high * 0.66],
          [0, high * 1.15],
        ],
        wide + 0.06,
      ),
    [long, high, wide],
  );
  useEffect(() => () => roof.dispose(), [roof]);
  return (
    <>
      <mesh position={[0, high * 0.33, 0]} castShadow>
        <boxGeometry args={[wide, high * 0.66, long]} />
        <meshStandardMaterial color={color} roughness={0.85} />
      </mesh>
      <mesh geometry={roof} castShadow>
        <meshStandardMaterial color="#7d3b2c" roughness={0.9} />
      </mesh>
      {[-0.13, 0.13].map((z) => (
        <mesh key={z} position={[-wide / 2 - 0.002, high * 0.36, z]}>
          <boxGeometry args={[0.008, 0.1, 0.1]} />
          <meshStandardMaterial color="#20323c" roughness={0.2} />
        </mesh>
      ))}
    </>
  );
}

function Boat({ size: [long, high, wide], color }: Thing) {
  const hull = useMemo(
    () =>
      profile(
        [
          [-long / 2 + 0.06, 0],
          [long / 2 - 0.18, 0],
          [long / 2, high],
          [-long / 2, high],
        ],
        wide,
      ),
    [long, high, wide],
  );
  useEffect(() => () => hull.dispose(), [hull]);
  return (
    <>
      <mesh geometry={hull} castShadow>
        <meshStandardMaterial color={color} roughness={0.5} />
      </mesh>
      <mesh position={[0, high + 0.07, -0.12]} castShadow>
        <boxGeometry args={[wide * 0.62, 0.14, 0.26]} />
        <meshStandardMaterial color="#eef1ef" roughness={0.6} />
      </mesh>
      <mesh position={[0, high + 0.24, -0.12]}>
        <cylinderGeometry args={[0.012, 0.012, 0.22, 8]} />
        <meshStandardMaterial color="#e76624" roughness={0.6} />
      </mesh>
    </>
  );
}

/** El agua del canal, la pala, la compuerta, el dique y lo que se lleva la corriente. */
export function FlumeView({ runtime }: { runtime: GameRuntime }) {
  const [shown, setShown] = useState({
    thing: runtime.rigs.flume.thing,
    dike: null as Dike | null,
  });
  const ribbon = useMemo(() => {
    const { water } = runtime.rigs.flume;
    return new WaterRibbon(water.cells, water.cell, WIDE);
  }, [runtime]);
  useEffect(() => () => ribbon.dispose(), [ribbon]);
  const gate = useRef<Mesh>(null);
  const paddle = useRef<Mesh>(null);
  const body = useRef<Group>(null);
  const changes = useRef(-1);

  useFrame(() => {
    const rig = runtime.rigs.flume;
    const now = rig.hasWall ? rig.dike : null;
    if (rig.thing !== shown.thing || now !== shown.dike) setShown({ thing: rig.thing, dike: now });
    if (!rig.isRunning && changes.current === rig.changes) return;
    // Un fotograma más al calmarse.
    changes.current = rig.isRunning ? -1 : rig.changes;
    const { water } = rig;
    ribbon.draw(water.bed, water.depth, (i) => {
      if (i === 0 || i + 1 >= water.cells) return 0;
      // Espuma donde el agua se atropella.
      const squeeze = (water.speedAt(i - 1) - water.speedAt(i + 1)) / (2 * water.cell);
      return squeeze * 0.14 + Math.max(0, Math.abs(water.speedAt(i)) - 2.2) * 0.25;
    });
    if (gate.current) {
      gate.current.visible = rig.mode === 'dam';
      gate.current.position.y = FLOOR + HIGH / 2 + rig.lift * (HIGH + 0.15);
    }
    if (paddle.current) paddle.current.position.z = FROM + 0.02 + Math.min(0.9, rig.paddle * 0.5);
    if (body.current) {
      const { at, y, tilt } = rig.spotAt(runtime.blend);
      body.current.position.set(X, FLOOR + y, FROM + at);
      body.current.rotation.x = -tilt;
    }
  });

  const { thing, dike } = shown;
  return (
    <>
      <mesh
        geometry={ribbon.geometry}
        position={[X, FLOOR, FROM]}
        frustumCulled={false}
        renderOrder={1}
      >
        <meshStandardMaterial
          vertexColors
          transparent
          opacity={0.82}
          roughness={0.12}
          side={DoubleSide}
        />
      </mesh>
      <mesh ref={gate} position={[X, FLOOR + HIGH / 2, FROM + FLUME.gate]} castShadow>
        <boxGeometry args={[WIDE - 0.01, HIGH, 0.04]} />
        <meshStandardMaterial color="#e76624" roughness={0.45} metalness={0.3} />
      </mesh>
      <mesh ref={paddle} position={[X, FLOOR + HIGH / 2, FROM + 0.02]}>
        <boxGeometry args={[WIDE - 0.02, HIGH - 0.05, 0.05]} />
        <meshStandardMaterial color="#8b959a" roughness={0.35} metalness={0.7} />
      </mesh>
      {dike && (
        <mesh
          position={[X, FLOOR + flumeBed(dike.at, null) + dike.rise / 2, FROM + dike.at]}
          castShadow
        >
          <boxGeometry args={[WIDE - 0.01, dike.rise, dike.thick]} />
          <meshStandardMaterial color="#8f8d86" roughness={0.95} />
        </mesh>
      )}
      <group ref={body}>
        {thing && (thing.looks === 'house' ? <House {...thing} /> : <Boat {...thing} />)}
      </group>
      <Panes panes={FLUME_PANES} />
    </>
  );
}
