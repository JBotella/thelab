import { useMemo, useRef } from 'react';
import { drawBalance } from '@/engine/rendering/balanceScreen';
import { drawPanel } from '@/engine/rendering/panelScreen';
import type { PanelModel } from '@/entities/apparatus';
import { getPart } from '@/entities/registry';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import type { ApparatusReading } from '@/systems/apparatus';
import { FollowPiece } from './FollowPiece';
import { ScreenExtras } from './ScreenExtras';
import { useScreen } from './useScreen';

const INTERVAL = 0.15;
function Panel({
  panel: { position, width, height, tilt = 0, both },
  read,
}: {
  panel: PanelModel;
  read: () => ApparatusReading | null;
}) {
  const drawn = useRef('');
  const { ref, texture } = useScreen({ width, height, interval: INTERVAL }, (canvas, all) => {
    const reading = read();
    const text = JSON.stringify(reading);
    if (text === drawn.current && !all) return 'same';
    drawn.current = text;
    if (reading?.balance) drawBalance(canvas, reading);
    else drawPanel(canvas, reading);
    return reading?.quantities.length ? 'lit' : 'dark';
  });
  return (
    <mesh ref={ref} position={position} rotation={[-tilt, 0, 0]}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
      <ScreenExtras {...{ width, height, texture }} back={both && 2 * position[2]} />
    </mesh>
  );
}

/** Las pantallas de los aparatos. */
export function ApparatusView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const shown = useMemo(
    () => Object.values(entities).filter(({ type }) => getPart(type).panel),
    [entities],
  );
  return shown.map(({ id, type, params }) => (
    <FollowPiece key={id} id={id} runtime={runtime}>
      <Panel panel={getPart(type).panel!(params)} read={() => runtime.gaugeOf(id)} />
    </FollowPiece>
  ));
}
