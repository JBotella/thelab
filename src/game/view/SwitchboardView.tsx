import { useEffect, useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { BOARD_LINES, lineAt } from '@/entities/electricity/switchboard';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { FollowPiece } from './FollowPiece';

/** Píxeles por cada m de un cuadro de los de serie. */
const PIXELS = 800;

/** Lo que pone junto a cada pareja de bornes. */
function drawLabels(width: number, height: number): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = PIXELS;
  canvas.height = Math.round((PIXELS * height) / width);
  const context = canvas.getContext('2d')!;
  const scale = canvas.width / width;
  context.fillStyle = '#22282b';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (const { name, at } of BOARD_LINES) {
    const [x, y] = lineAt(at, width, height);
    const [px, py] = [canvas.width / 2 + x * scale, canvas.height / 2 - y * scale];
    context.font = `700 ${PIXELS * 0.042}px Bahnschrift, 'DIN Alternate', sans-serif`;
    context.fillText(name, px, py - PIXELS * 0.062);
    context.fillText('+', px - PIXELS * 0.095, py);
    context.fillText('−', px + PIXELS * 0.095, py);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function Labels({ params }: Pick<EntityRecord, 'params'>) {
  const [width, height] = [params.width!, params.height!];
  const texture = useMemo(() => drawLabels(width, height), [width, height]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh position={[0, 0, lineAt([0, 0], width, height)[2] + 0.001]}>
      <planeGeometry args={[width, height]} />
      <meshStandardMaterial map={texture} transparent depthWrite={false} roughness={0.7} />
    </mesh>
  );
}

/** Los letreros de los cuadros eléctricos. */
export function SwitchboardView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const boards = useMemo(
    () => Object.values(entities).filter(({ type }) => type === 'electric.switchboard'),
    [entities],
  );
  return boards.map(({ id, params }) => (
    <FollowPiece key={id} id={id} runtime={runtime}>
      <Labels params={params} />
    </FollowPiece>
  ));
}
