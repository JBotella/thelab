import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Vector3, type Group } from 'three';
import type { Vec3 } from '@/core/math';
import type { WorldDocument } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useSimulationStore } from '@/state/simulationStore';
import { useWorldStore } from '@/state/worldStore';
import { jammedPieces, type Jam } from '@/systems/mechanics/jams';
import { JAM_COLOR } from './jamColor';

const INTERVAL = 0.25;
/** Radio de la marca por cada metro de distancia: en pantalla mide siempre lo mismo. */
const MARK_SIZE = 0.009;
const MARK = { depthTest: false, depthWrite: false, transparent: true } as const;

/** Mientras no se toquen sus piezas ni sus correas, el aviso sigue valiendo. */
const isCurrent = (jam: Jam, before: WorldDocument, now: WorldDocument) =>
  jammedPieces(jam).every((id) => now.entities[id] && now.entities[id] === before.entities[id]) &&
  (jam.kind !== 'clash' || jam.belts.every((id) => now.connections[id]));

/** Señala el punto exacto en que se rozan dos piezas, aunque lo tape algo. */
function RubMark({ point }: { point: Vec3 }) {
  const ref = useRef<Group>(null);
  useFrame(({ camera }) => {
    const distance = camera.position.distanceTo(new Vector3(...point));
    ref.current?.scale.setScalar(distance * MARK_SIZE);
  });
  return (
    <group ref={ref} position={point}>
      <mesh renderOrder={12}>
        <sphereGeometry args={[1.6, 20, 14]} />
        <meshBasicMaterial color="#ffffff" {...MARK} />
      </mesh>
      <mesh renderOrder={13}>
        <sphereGeometry args={[1.1, 20, 14]} />
        <meshBasicMaterial color={JAM_COLOR} {...MARK} />
      </mesh>
    </group>
  );
}

/**
 * Publica qué tiene atascados los mecanismos y marca dónde se rozan. Al detener la simulación el
 * aviso se queda, que es cuando se puede arreglar, hasta que se cambia algo de lo señalado.
 */
export function JamView({ runtime }: { runtime: GameRuntime }) {
  const jams = useSimulationStore((state) => state.jams);
  const wait = useRef(0);
  const seen = useRef<WorldDocument | null>(null);

  useFrame((_, delta) => {
    wait.current += delta;
    if (wait.current < INTERVAL) return;
    wait.current = 0;
    const { world } = useWorldStore.getState();
    const before = seen.current ?? world;
    seen.current = world;
    const shown = useSimulationStore.getState().jams;
    const kept = shown.filter(
      (jam) => !runtime.isActive(jammedPieces(jam)[0]!) && isCurrent(jam, before, world),
    );
    const next = [...kept, ...runtime.jams];
    if (next.length === shown.length && next.every((jam, i) => jam === shown[i])) return;
    useSimulationStore.setState({ jams: next });
  });

  return jams.map(
    (jam) => jam.kind === 'rub' && <RubMark key={`${jam.a} ${jam.b}`} point={jam.point} />,
  );
}
