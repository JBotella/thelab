import { PLATES, plateLike, type Plate } from '@/entities/ballistics/data';
import { getMaterial } from '@/materials/catalog';
import { thermalOf } from '@/materials/thermal';

/** De qué está hecho un maniquí, y lo que eso cambia. */
export interface Stuff {
  readonly materialId: string;
  readonly isGel: boolean;
  /** kg/m³ */
  readonly density: number;
  /** Lo que se le parece al recibir una bala. */
  readonly plate: Plate;
  /** Veces más que el gel que aguanta una onda, un golpe o un tirón. */
  readonly tough: number;
  /** J/(kg·K) */
  readonly heat: number;
  /** °C a los que se funde y J/kg que le cuesta; null si no se funde. */
  readonly melts: { readonly celsius: number; readonly latent: number } | null;
  readonly burns: boolean;
  /** Parte de su calor que pasa por segundo al cubito de al lado. */
  readonly spreads: number;
}

export const GEL_ID = 'ballistic-gel';
/** Lo que aguanta cada clase de placa, comparada con el gel. */
const TOUGH: Readonly<Record<Plate['kind'], number>> = {
  gel: 1,
  brittle: 0.6,
  soft: 5,
  fabric: 12,
  metal: 40,
};
/** El hormigón es duro, pero salta con una onda. */
const TOUGHER: Readonly<Record<string, number>> = { concrete: 6, foam: 0.8, rubber: 8, plastic: 6 };

const known = new Map<string, Stuff>();
export function stuffOf(materialId: string): Stuff {
  const found = known.get(materialId);
  if (found) return found;
  const material = getMaterial(materialId);
  const { density } = material.physical;
  const isGel = materialId === GEL_ID;
  const plate = isGel ? PLATES.find(({ kind }) => kind === 'gel')! : plateLike(materialId, density);
  const thermal = thermalOf(materialId);
  const burns = isGel || material.burns !== undefined;
  const melting = () => {
    if (isGel) return { celsius: 120, latent: 150e3 };
    if (thermal.fusion) return { celsius: thermal.limit, latent: thermal.fusion.latent };
    // Los plásticos se ablandan; lo que arde y lo demás, no.
    return burns || thermal.limit > 400 ? null : { celsius: 180, latent: 200e3 };
  };
  const stuff: Stuff = {
    materialId,
    isGel,
    density,
    plate,
    tough: TOUGHER[materialId] ?? TOUGH[plate.kind],
    heat: thermal.heat,
    melts: melting(),
    burns,
    spreads: Math.min(0.8, 0.02 * thermal.conductivity),
  };
  known.set(materialId, stuff);
  return stuff;
}
