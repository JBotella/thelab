import type { Level } from '@/game/level/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { DoorView } from './DoorView';
import { ShapesMesh } from './ShapesMesh';
import { SignView } from './SignView';

export function LevelView({ level, runtime }: { level: Level; runtime: GameRuntime }) {
  return (
    <>
      {level.pieces.map(({ materialId, solid, shapes }) => (
        <ShapesMesh key={`${materialId}:${solid}`} shapes={shapes} materialId={materialId} />
      ))}
      {level.signs.map((sign) => (
        <SignView key={sign.position.join()} sign={sign} />
      ))}
      <DoorView door={level.door} runtime={runtime} />
    </>
  );
}
