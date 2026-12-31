import { getPart } from './registry';
import type { ParamSpec } from './types';

/** Un máximo que el jugador puede cambiar en la configuración. */
interface Limit {
  readonly type: string;
  readonly key: string;
  /** Cómo se llama en el panel, si el nombre de la pieza no basta. */
  readonly label: string;
}

export const LIMITS: readonly Limit[] = [
  { type: 'motor.rocket', key: 'thrust', label: 'Cohete: empuje' },
  { type: 'motor.rocket', key: 'propellant', label: 'Cohete: combustible' },
  { type: 'motor.jet', key: 'thrust', label: 'Reactor: empuje' },
  { type: 'motor.jet', key: 'propellant', label: 'Reactor: queroseno' },
  { type: 'chemistry.torch', key: 'power', label: 'Soplete: potencia' },
  { type: 'optics.laser', key: 'power', label: 'Láser: cada rayo' },
  { type: 'chemistry.furnace', key: 'power', label: 'Horno: potencia' },
  { type: 'chemistry.furnace', key: 'target', label: 'Horno: temperatura' },
  { type: 'ballistics.charge', key: 'grams', label: 'Carga: gramos de TNT' },
  { type: 'ballistics.gun', key: 'charge', label: 'Cañón: velocidad' },
  { type: 'ballistics.gun', key: 'grams', label: 'Cañón: peso de la bala' },
  { type: 'ballistics.gun', key: 'calibre', label: 'Cañón: calibre' },
  { type: 'ballistics.gun', key: 'powder', label: 'Cañón: pólvora' },
  { type: 'ballistics.gun', key: 'barrel', label: 'Cañón: largo del cañón' },
  { type: 'motor.propeller', key: 'power', label: 'Motor de hélice: potencia' },
  { type: 'motor.combustion', key: 'speed', label: 'Motor de gasolina: giro' },
  { type: 'motor.combustion', key: 'torque', label: 'Motor de gasolina: par' },
];

/** Los que ha cambiado el jugador, por `limitKey`. */
export type LimitChanges = Readonly<Record<string, number>>;
export const limitKey = (type: string, key: string) => `${type}/${key}`;

export const specOf = ({ type, key }: Limit): ParamSpec =>
  getPart(type).params.find((spec) => spec.key === key)!;

/** Hasta dónde deja llegar el inspector. Lo que ya pasa de ahí se respeta. */
export function maxOf(type: string, spec: ParamSpec, changes: LimitChanges): number {
  const chosen = changes[limitKey(type, spec.key)];
  return chosen === undefined
    ? spec.max
    : Math.min(spec.ceiling ?? spec.max, Math.max(spec.min, chosen));
}
