import { useMemo, useRef } from 'react';
import { drawScope } from '@/engine/rendering/scopeScreen';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { FollowPiece } from './FollowPiece';
import { ScreenExtras } from './ScreenExtras';
import { useScreen } from './useScreen';

const INTERVAL = 1 / 20;

interface ScreenProps {
  entity: EntityRecord;
  runtime: GameRuntime;
}

function Screen({ entity, runtime }: ScreenProps) {
  const { position, width, height } = getPart(entity.type).screen!(entity.params);
  const lit = useRef(false);
  const { ref, texture } = useScreen({ width, height, interval: INTERVAL }, (canvas, all) => {
    const waves = runtime.readingOf(entity.id)?.waves ?? null;
    // Apagada no cambia: no hace falta volver a enviarla a la gráfica.
    if (!waves && !lit.current && !all) return 'same';
    lit.current = waves !== null;
    drawScope(canvas, waves);
    return waves ? 'lit' : 'dark';
  });
  return (
    <FollowPiece id={entity.id} runtime={runtime}>
      <mesh ref={ref} position={position}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
        <ScreenExtras {...{ width, height, texture }} />
      </mesh>
    </FollowPiece>
  );
}

/** Pantallas de los osciloscopios. */
export function ScreenView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const screens = useMemo(
    () => Object.values(entities).filter(({ type }) => getPart(type).screen),
    [entities],
  );
  return screens.map((entity) => <Screen key={entity.id} entity={entity} runtime={runtime} />);
}
