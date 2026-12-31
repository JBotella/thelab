import type { ApparatusModel } from '@/entities/apparatus';
import type { EntityRecord } from '@/entities/types';
import { Anemometer } from './Anemometer';
import { Switchboard } from './Switchboard';
import {
  Dynamometer,
  Manometer,
  Clamp,
  Multimeter,
  Photogate,
  Rangefinder,
  Scale,
} from './instruments';
import { Fork, Microphone, Speaker, Tank, Tube, VibratingString } from './waves';
import { Chromatography, Crystals, Electrolysis, HomemadeCell, Still } from './chemistry';
import { Press, Seismograph, Shaker, Tower } from './ground';
import { Dish, Microscope, Plant, Waterweed } from './biology';
import { CloudChamber, DoubleSlit, Geiger, Photocell, Shield, Source } from './quantum';
import {
  Charge,
  Chronograph,
  Dummy,
  FireTest,
  Gun,
  Pendulum,
  PressureGauge,
  Target,
} from './ballistics';
import { SteamPlant } from './SteamPlant';
import { BellJar, Bottle, ParticleBox, SteamEngine, Syringe } from './gases';
import { Compass, Filings, Teslameter } from './magnetic';
import type { Apparatus } from './types';

export type {
  Apparatus,
  ApparatusReading,
  Balance,
  CableEnd,
  Curve,
  Quantity,
  Surroundings,
} from './types';

export function createApparatus(entity: EntityRecord, model: ApparatusModel): Apparatus {
  switch (model.kind) {
    case 'scale':
      return new Scale(entity, model);
    case 'dynamometer':
      return new Dynamometer(entity, model);
    case 'photogate':
      return new Photogate(entity, model);
    case 'anemometer':
      return new Anemometer(entity, model);
    case 'steamPlant':
      return new SteamPlant(entity, model);
    case 'switchboard':
      return new Switchboard(entity, model);
    case 'clamp':
      return new Clamp(entity, model);
    case 'multimeter':
      return new Multimeter(entity, model);
    case 'manometer':
      return new Manometer(entity, model);
    case 'rangefinder':
      return new Rangefinder(entity, model);
    case 'compass':
      return new Compass(entity, model);
    case 'filings':
      return new Filings(entity, model);
    case 'teslameter':
      return new Teslameter(entity, model);
    case 'belljar':
      return new BellJar(entity, model);
    case 'syringe':
      return new Syringe(entity, model);
    case 'bottle':
      return new Bottle(entity, model);
    case 'steam':
      return new SteamEngine(entity, model);
    case 'fork':
      return new Fork(entity, model);
    case 'speaker':
      return new Speaker(entity, model);
    case 'microphone':
      return new Microphone(entity, model);
    case 'string':
      return new VibratingString(entity, model);
    case 'tube':
      return new Tube(entity, model);
    case 'tank':
      return new Tank(entity, model);
    case 'electrolysis':
      return new Electrolysis(entity, model);
    case 'cell':
      return new HomemadeCell(entity, model);
    case 'still':
      return new Still(entity, model);
    case 'crystals':
      return new Crystals(entity, model);
    case 'paper':
      return new Chromatography(entity, model);
    case 'press':
      return new Press(entity, model);
    case 'shaker':
      return new Shaker(entity, model);
    case 'tower':
      return new Tower(entity, model);
    case 'seismograph':
      return new Seismograph(entity, model);
    case 'microscope':
      return new Microscope(entity, model);
    case 'dish':
      return new Dish(entity, model);
    case 'plant':
      return new Plant(entity, model);
    case 'waterweed':
      return new Waterweed(entity, model);
    case 'source':
      return new Source(entity, model);
    case 'geiger':
      return new Geiger(entity, model);
    case 'shield':
      return new Shield(entity, model);
    case 'cloud':
      return new CloudChamber(entity, model);
    case 'slits':
      return new DoubleSlit(entity, model);
    case 'photocell':
      return new Photocell(entity, model);
    case 'gun':
      return new Gun(entity, model);
    case 'target':
      return new Target(entity, model);
    case 'chronograph':
      return new Chronograph(entity, model);
    case 'pendulum':
      return new Pendulum(entity, model);
    case 'fireTest':
      return new FireTest(entity, model);
    case 'charge':
      return new Charge(entity, model);
    case 'dummy':
      return new Dummy(entity, model);
    case 'pressureGauge':
      return new PressureGauge(entity, model);
    case 'particles':
      return new ParticleBox(entity, model);
  }
}

export { Clamp } from './instruments';

export { SteamPlant } from './SteamPlant';
export { Anemometer } from './Anemometer';
