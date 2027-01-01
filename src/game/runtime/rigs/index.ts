import type { PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import type { RigId } from '@/game/level/types';
import { Bridge } from './Bridge';
import { Centrifuge } from './Centrifuge';
import { Cyclotron } from './Cyclotron';
import { Maglev } from './Maglev';
import { Reactor } from './Reactor';
import { Lasers } from './Lasers';
import { GasGun } from './GasGun';
import { Shock } from './Shock';
import { Plaza } from './Plaza';
import { Tellurion } from './Tellurion';
import { Well } from './Well';
import { Flume } from './Flume';
import type { Rig } from './Rig';
import { Wrecker } from './Wrecker';

/** Las máquinas grandes: cada una se mueve sola y se maneja con su pupitre. */
export const createRigs = (physics: PhysicsWorld) =>
  ({
    wrecker: new Wrecker(physics),
    bridge: new Bridge(physics),
    flume: new Flume(physics),
    centrifuge: new Centrifuge(physics),
    cyclotron: new Cyclotron(),
    well: new Well(),
    tellurion: new Tellurion(),
    plaza: new Plaza(),
    shockTube: new Shock(),
    gasGun: new GasGun(),
    lasers: new Lasers(),
    reactor: new Reactor(),
    maglev: new Maglev(physics),
  }) satisfies Record<RigId, Rig>;
export type Rigs = ReturnType<typeof createRigs>;
