import type { PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import type { RigId } from '@/game/level/types';
import type { Rig } from './Rig';
import { Wrecker } from './Wrecker';

/** Las máquinas grandes: cada una se mueve sola y se maneja con su pupitre. */
export const createRigs = (physics: PhysicsWorld) =>
  ({ wrecker: new Wrecker(physics) }) satisfies Record<RigId, Rig>;
export type Rigs = ReturnType<typeof createRigs>;
