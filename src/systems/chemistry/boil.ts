import { clamp } from '@/core/math';

/** Parte del recipiente que hierve por segundo con la que se ve todo el vapor. */
const FULL_STEAM = 0.002;
/** W por litro de algo que se enfría de golpe, con los que se ve todo el vapor. */
const FULL_SIZZLE = 1500;
/** °C desde los que el aire disuelto se despega en burbujas, y desde los que humea. */
const [FIZZES, SMOKES, BOILS] = [68, 55, 100] as const;

/** Cómo hierve un líquido, todo de 0 a 1. */
export interface Boil {
  /** A borbotones: burbujas de vapor que llegan arriba. */
  readonly rolling: number;
  /** Antes de hervir: burbujas pequeñas, pegadas al fondo o que se deshacen por el camino. */
  readonly simmer: number;
  /** El vaho que sale. */
  readonly vapour: number;
}

export function boilOf(
  {
    steam,
    capacity,
    temperature,
    volume,
  }: {
    readonly steam: number;
    readonly capacity: number;
    readonly temperature: number;
    readonly volume: number;
  },
  /** W que le da algo muy caliente que tiene dentro. */
  sizzle: number,
): Boil {
  if (volume <= 0) return { rolling: 0, simmer: 0, vapour: 0 };
  const steaming = steam / capacity / FULL_STEAM + sizzle / capacity / FULL_SIZZLE;
  // Con poco fuego ya se ve que hierve: la raíz lo acerca a lo que nota el ojo.
  const rolling = Math.sqrt(clamp(steaming, 0, 1));
  const warm = clamp((temperature - FIZZES) / (BOILS - FIZZES), 0, 1);
  const wisps = 0.22 * clamp((temperature - SMOKES) / (BOILS - SMOKES), 0, 1);
  return {
    rolling,
    simmer: warm * (1 - rolling * 0.6),
    vapour: Math.max(wisps, clamp(steaming, 0, 1), rolling * 0.45),
  };
}
