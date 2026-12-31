import type { PartParams } from '../types';
import { AMMO, PROJECTILES, TIPS, type Ammo, type Preset, type Projectile, type Tip } from './data';

/** J/kg que da al arder una pólvora sin humo. */
const HEAT = 3.8e6;
/** Lo que se enfrían los gases al abrirse, y kg/m³ con los que va suelta en su vaina. */
const COOLS = 0.24;
const PACKED = 900;
/** Parte de los gases que cuenta como si saliera con la bala. */
const DRAGGED = 1 / 3;
/** Calibres de largo desde los que el giro ya no la mantiene derecha. */
const TOO_LONG = 6.5;
/** Veces la presión para la que está hecha un arma con las que ya no se puede contar con ella. */
export const BURSTS = 1.5;

const areaOf = (diameter: number) => (Math.PI * diameter ** 2) / 4;

/** Lo que se dispara: la bala, y lo que la empuja. */
export interface Load {
  readonly preset: Preset;
  readonly ammo: Ammo;
  readonly projectile: Projectile;
  readonly tip: Tip;
  /** kg de pólvora; 0, la empuja aire. */
  readonly powder: number;
  /** m */
  readonly barrel: number;
  /** m de punta a culo. */
  readonly length: number;
  /** Presión media dentro del cañón, en veces la de esa munición de serie. */
  readonly strain: number;
  /** Tan larga que no vuela derecha. */
  readonly isUnstable: boolean;
  /** Algo no es como viene. */
  readonly isChanged: boolean;
}

interface Push {
  readonly mass: number;
  readonly diameter: number;
  readonly powder: number;
  readonly barrel: number;
}

/** J que hacen los gases al abrirse a lo largo del cañón, en una vaina para `usual` kg de pólvora. */
function workOf({ diameter, powder, barrel }: Push, usual: number): number {
  // Más pólvora de la que cabe necesita una vaina más grande.
  const chamber = Math.max(usual, powder) / PACKED;
  const opened = chamber + areaOf(diameter) * barrel;
  return powder * HEAT * (1 - (chamber / opened) ** COOLS);
}

const movedBy = ({ mass, powder }: Push) => mass + powder * DRAGGED;

/** m/s de salida. La de serie sale a la suya; lo que se cambia, desde ahí. */
function speedOf(push: Push, preset: Preset): number {
  if (preset.powder === 0) return preset.speed * Math.sqrt(preset.mass / push.mass);
  const known = (movedBy(preset) * preset.speed ** 2) / 2 / workOf(preset, preset.powder);
  return Math.sqrt((2 * known * workOf(push, preset.powder)) / movedBy(push));
}

/** Los valores de una munición: 0, el que trae. Los gramos y milímetros, como en el inspector. */
export const LOAD_KEYS = ['grams', 'calibre', 'powder', 'barrel', 'projectile', 'tip'] as const;
export type LoadKey = (typeof LOAD_KEYS)[number];

/** Lo que trae de serie, en las unidades del inspector. */
export const usualOf = (preset: Preset): Readonly<Record<LoadKey, number>> => ({
  grams: preset.mass * 1000,
  calibre: preset.diameter * 1000,
  powder: preset.powder * 1000,
  barrel: preset.barrel * 1000,
  projectile: PROJECTILES.findIndex(({ name }) => name === preset.projectile) + 1,
  tip: TIPS.findIndex(({ name }) => name === preset.tip) + 1,
});

export function loadOf(params: PartParams): Load {
  const preset = AMMO[params.ammo ?? 0] ?? AMMO[0]!;
  const usual = usualOf(preset);
  const value = (key: LoadKey) => params[key] || usual[key];
  const isOwn = (key: LoadKey) => !params[key] || params[key] === usual[key];
  const projectile = PROJECTILES[value('projectile') - 1]!;
  const tip = TIPS[value('tip') - 1]!;
  const push: Push = {
    mass: value('grams') / 1000,
    diameter: value('calibre') / 1000,
    // El aire comprimido no lleva pólvora.
    powder: preset.powder === 0 ? 0 : value('powder') / 1000,
    barrel: value('barrel') / 1000,
  };
  const { mass, diameter, powder, barrel } = push;
  const length = mass / (projectile.density * areaOf(diameter) * tip.fills);
  const isUnstable = length > TOO_LONG * diameter;
  const isSameShape = isOwn('projectile') && isOwn('tip');
  const speed = speedOf(push, preset);
  // Lo que se aplasta se abre dentro; lo duro sale como entró.
  const opens = projectile.nose === 'hard' || projectile.nose === 'carbide' ? 0.8 : tip.tumble;
  const pressure = (one: Push, pace: number) =>
    (movedBy(one) * pace ** 2) / (areaOf(one.diameter) * one.barrel);
  return {
    preset,
    projectile,
    tip,
    powder,
    barrel,
    length,
    isUnstable,
    strain: pressure(push, speed) / pressure(preset, preset.speed),
    isChanged: LOAD_KEYS.some((key) => !isOwn(key)),
    ammo: {
      name: preset.name,
      mass,
      diameter,
      speed,
      nose: projectile.nose,
      tumble: isUnstable ? Math.max(preset.tumble, 2.4) : isSameShape ? preset.tumble : opens,
      drag: (isSameShape ? preset.drag : tip.drag) * (isUnstable ? 2.5 : 1),
      bite: (isSameShape ? preset.bite : tip.bite) * (isUnstable ? 0.5 : 1),
    },
  };
}
