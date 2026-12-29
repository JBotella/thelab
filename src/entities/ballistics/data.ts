/** Un proyectil de ensayo. */
export interface Ammo {
  readonly name: string;
  /** kg, m y m/s al salir. */
  readonly mass: number;
  readonly diameter: number;
  readonly speed: number;
  /** De goma, rebota; blanda, se aplasta al dar en algo duro; dura, no. */
  readonly nose: 'rubber' | 'soft' | 'hard';
  /** Lo que lo frena algo blando: más, si da vueltas dentro. */
  readonly tumble: number;
}

/** El orden se guarda en las partidas. */
export const AMMO: readonly Ammo[] = [
  { name: 'Bola de goma', mass: 0.005, diameter: 0.018, speed: 120, nose: 'rubber', tumble: 0.5 },
  { name: 'Balín de aire', mass: 0.0005, diameter: 0.0045, speed: 170, nose: 'soft', tumble: 0.5 },
  { name: 'Lenta y pesada', mass: 0.008, diameter: 0.009, speed: 360, nose: 'soft', tumble: 0.7 },
  { name: 'Rápida y ligera', mass: 0.004, diameter: 0.0057, speed: 940, nose: 'soft', tumble: 2.4 },
  {
    name: 'De punta dura',
    mass: 0.0105,
    diameter: 0.00785,
    speed: 820,
    nose: 'hard',
    tumble: 1.2,
  },
];

export interface Plate {
  readonly name: string;
  readonly color: string;
  /** kg/m³ */
  readonly density: number;
  /**
   * J que cuesta agujerearlo, por cada mm de calibre a la 1,5 y de grosor a la 1,4 (De Marre). En lo
   * blando manda lo que frena, como en el agua, y no se usa.
   */
  readonly toughness: number;
  /** Cómo se comporta. */
  readonly kind: 'metal' | 'soft' | 'brittle' | 'fabric' | 'gel';
}

export const PLATES: readonly Plate[] = [
  { name: 'Madera', color: '#b98d5c', density: 500, toughness: 0.0085, kind: 'soft' },
  { name: 'Aluminio', color: '#c4cbd0', density: 2700, toughness: 2.3, kind: 'metal' },
  { name: 'Acero', color: '#7f8a91', density: 7850, toughness: 7.3, kind: 'metal' },
  { name: 'Vidrio', color: '#bfe3e6', density: 2500, toughness: 0.35, kind: 'brittle' },
  { name: 'Hormigón', color: '#a9aba8', density: 2400, toughness: 0.35, kind: 'metal' },
  { name: 'Kevlar', color: '#d9b945', density: 1200, toughness: 1.56, kind: 'fabric' },
  { name: 'Gel balístico', color: '#e9c98f', density: 1030, toughness: 0, kind: 'gel' },
];

/** Lo que se mete en el horno de ensayo. */
export interface Lining {
  readonly name: string;
  readonly color: string;
  /** W/(m·K), kg/m³ y J/(kg·K). */
  readonly conducts: number;
  readonly density: number;
  readonly heat: number;
  /** °C a los que falla la cara del fuego: arde o se funde; null si aguanta. */
  readonly fails: { readonly celsius: number; readonly how: 'burns' | 'melts' } | null;
  /** J/kg que se lleva el agua que tiene dentro al evaporarse, a unos 100 °C. */
  readonly water: number;
}

export const LININGS: readonly Lining[] = [
  {
    name: 'Acero',
    color: '#7f8a91',
    conducts: 45,
    density: 7850,
    heat: 600,
    fails: null,
    water: 0,
  },
  {
    name: 'Aluminio',
    color: '#c4cbd0',
    conducts: 180,
    density: 2700,
    heat: 950,
    fails: { celsius: 640, how: 'melts' },
    water: 0,
  },
  {
    name: 'Madera',
    color: '#b98d5c',
    conducts: 0.15,
    density: 500,
    heat: 1600,
    fails: { celsius: 300, how: 'burns' },
    water: 200_000,
  },
  {
    name: 'Yeso',
    color: '#ecebe5',
    conducts: 0.25,
    density: 850,
    heat: 1000,
    fails: null,
    water: 450_000,
  },
  {
    name: 'Hormigón',
    color: '#a9aba8',
    conducts: 1.3,
    density: 2300,
    heat: 1000,
    fails: null,
    water: 70_000,
  },
  {
    name: 'Lana de roca',
    color: '#b7a25a',
    conducts: 0.07,
    density: 120,
    heat: 840,
    fails: null,
    water: 0,
  },
];

const plateNamed = (name: string) => PLATES.find((plate) => plate.name === name)!;
const LIKE: Readonly<Record<string, string>> = {
  steel: 'Acero',
  zinc: 'Aluminio',
  tin: 'Aluminio',
  lead: 'Aluminio',
  aluminium: 'Aluminio',
  glass: 'Vidrio',
  'flint-glass': 'Vidrio',
  mirror: 'Vidrio',
  ice: 'Vidrio',
  ceramic: 'Vidrio',
  silicon: 'Vidrio',
  concrete: 'Hormigón',
};

/** Qué placa se le parece más a un material cualquiera. Lo ligero cuesta lo que su densidad. */
export function plateLike(materialId: string, density: number): Plate {
  const known = LIKE[materialId];
  if (known) return plateNamed(known);
  if (density > 6000) return plateNamed('Acero');
  const wood = plateNamed('Madera');
  return { ...wood, density, toughness: wood.toughness * (density / wood.density) };
}
