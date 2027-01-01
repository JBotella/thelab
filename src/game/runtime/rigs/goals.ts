import type { RigId } from '@/game/level/types';
import { THROW } from '@/game/level/lasers';
import { firstMark } from '@/systems/optics/diffraction';
import { THINGS } from './Flume';
import { TARGETS } from './GasGun';
import type { Rigs } from './index';

export interface Goal<R> {
  readonly text: string;
  /** Se está cumpliendo ahora mismo. */
  readonly isMet: (rig: R) => boolean;
}

/** Retos de cada máquina, del más fácil al más difícil. No cambiar el orden: se guarda su número. */
export const GOALS: { readonly [K in RigId]: readonly Goal<Rigs[K]>[] } = {
  wrecker: [
    {
      text: 'Arranca un ladrillo con la bola de 100 kg',
      isMet: ({ wall, mass, fallen }) =>
        wall.name === 'Ladrillo' && mass <= 100 && wall.tough >= 149 && fallen > 0,
    },
    {
      text: 'Arranca cinco trozos del muro de hormigón',
      isMet: ({ wall, fallen }) =>
        wall.name === 'Hormigón armado' && wall.tough >= 12_999 && fallen >= 5,
    },
  ],
  bridge: [
    {
      text: 'Que un puente de 250 kg o menos aguante 10 toneladas',
      isMet: ({ load, mass }) => mass <= 250 && load >= 10_000,
    },
    {
      text: 'Que uno así aguante 30 toneladas',
      isMet: ({ load, mass }) => mass <= 250 && load >= 30_000,
    },
  ],
  flume: [
    {
      text: 'Arrastra el barco más de 2 m',
      isMet: ({ thing, spot }) => thing?.looks === 'boat' && Math.abs(spot.at - thing.at) > 2,
    },
    {
      text: 'Salva la casa de madera de una presa de 70 cm o más',
      isMet: (rig) =>
        rig.thing !== null &&
        rig.thing === THINGS[0] &&
        rig.mode === 'dam' &&
        rig.height >= 0.7 &&
        rig.age > 15 &&
        Math.abs(rig.spot.at - rig.thing.at) < 0.05,
    },
  ],
  centrifuge: [
    { text: 'Rompe el huevo', isMet: ({ cargo, isBroken }) => cargo.looks === 'egg' && isBroken },
    {
      text: 'Súbete y aguanta 6 g diez segundos sin desmayarte',
      isMet: ({ isAboard, goal, held, pilot }) =>
        isAboard && goal >= 6 && held > 10 && !pilot.isOut,
    },
  ],
  cyclotron: [
    {
      text: 'Saca protones con más de 15 MeV',
      isMet: ({ projectile, hasHit, energy }) =>
        projectile.name === 'Protones' && hasHit && energy > 15,
    },
    {
      text: 'Saca partículas alfa con más de 40 MeV',
      isMet: ({ projectile, hasHit, energy }) => projectile.charge === 2 && hasHit && energy > 40,
    },
  ],
  maglev: [
    {
      text: 'Que flote con 2 kg encima',
      isMet: ({ state, load }) => state === 'floating' && load >= 2,
    },
    {
      text: 'Tres vueltas boca abajo',
      isMet: ({ state, isFlipped, laps }) => state === 'floating' && isFlipped && laps >= 3,
    },
  ],
  reactor: [
    {
      text: 'Que devuelva más de lo que se le mete',
      isMet: ({ isOn, age, gain }) => isOn && age > 5 && gain > 1,
    },
    {
      text: 'Diez veces más, sin que sea tan grande como ITER',
      isMet: ({ isOn, age, gain, size }) => isOn && age > 5 && gain > 10 && size.major < 6,
    },
  ],
  lasers: [
    {
      text: 'Separa los puntos de la red más de metro y medio',
      isMet: ({ isOn, target, color }) =>
        isOn &&
        target.kind === 'grating' &&
        (firstMark(target, color.wavelength, THROW) ?? 0) > 1.5,
    },
    {
      text: 'Haz nacer diez anillos moviendo el espejo',
      isMet: ({ moved, color }) => (2 * moved) / color.wavelength >= 10,
    },
  ],
  gasGun: [
    { text: 'Pasa de 6 km/s', isMet: ({ hasHit, shot }) => hasHit && shot!.speed > 6000 },
    {
      text: 'Atraviesa el escudo con la bolita que, más deprisa, se queda en él',
      isMet: ({ hasHit, shot, target, ball }) =>
        hasHit && target === TARGETS[0] && ball < 0.004 && shot!.hit.damage === 'holed',
    },
  ],
  shockTube: [
    {
      text: 'Echa abajo el muro de ladrillo',
      isMet: ({ subject, harm }) => subject.looks === 'bricks' && harm > 0,
    },
    {
      text: 'Rompe el cristal laminado sin que se suelte del marco',
      isMet: ({ subject, harm, tube }) =>
        subject.looks === 'laminated' && harm === 1 && (tube?.time ?? 0) > 0.018,
    },
  ],
  well: [
    { text: 'Lanza un planeta que no vuelva nunca', isMet: ({ hasEscaped }) => hasEscaped },
    {
      text: 'Que dé la vuelta en menos de 200 días',
      isMet: ({ lapDays }) => lapDays !== null && lapDays < 200,
    },
  ],
  tellurion: [
    { text: 'Encuentra un eclipse de Luna', isMet: ({ state }) => state.eclipse === 'moon' },
    {
      text: 'Que haya cuatro eclipses en 60 días',
      isMet: ({ seen, elapsed }) => seen >= 4 && elapsed < 60,
    },
  ],
  plaza: [
    { text: 'Salta más de 5 m de alto', isMet: ({ jump }) => jump > 5 },
    {
      text: 'Salta en Júpiter: no pasarás de medio metro',
      isMet: ({ world, jump }) => world.name.startsWith('Júpiter') && jump > 0.1,
    },
  ],
};
