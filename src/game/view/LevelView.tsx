import type { Level } from '@/game/level/types';
import { ShapesMesh } from './ShapesMesh';
import { WallSign } from './WallSign';

export function LevelView({ level }: { level: Level }) {
  return (
    <>
      {level.pieces.map(({ materialId, solid, shapes }) => (
        <ShapesMesh key={`${materialId}:${solid}`} shapes={shapes} materialId={materialId} />
      ))}
      <WallSign />
    </>
  );
}
