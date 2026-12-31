/** Un proyectil de ensayo. */
export interface Ammo {
  readonly name: string;
  /** kg, m y m/s al salir. */
  readonly mass: number;
  readonly diameter: number;
  readonly speed: number;
  /** De goma, rebota; el hielo se deshace; blanda, se aplasta al dar en algo duro; las otras, no. */
  readonly nose: 'rubber' | 'fragile' | 'soft' | 'hard' | 'carbide';
  /** Lo que lo frena algo blando: más, si da vueltas o se abre dentro. */
  readonly tumble: number;
  /** Lo que lo frena el aire. */
  readonly drag: number;
  /** Lo que ayuda su forma a entrar en algo duro. */
  readonly bite: number;
}

/** De qué puede ser una bala. */
export interface Projectile {
  readonly name: string;
  /** kg/m³ */
  readonly density: number;
  readonly nose: Ammo['nose'];
  readonly color: string;
}

/** El orden se guarda en las partidas: las nuevas, al final. */
export const PROJECTILES: readonly Projectile[] = [
  { name: 'Plomo', density: 11340, nose: 'soft', color: '#8d959b' },
  { name: 'Plomo con camisa de cobre', density: 10600, nose: 'soft', color: '#c08a3e' },
  { name: 'Cobre', density: 8960, nose: 'soft', color: '#c9713f' },
  { name: 'Acero', density: 7850, nose: 'hard', color: '#3a4046' },
  { name: 'Carburo de tungsteno', density: 15600, nose: 'carbide', color: '#23282c' },
  { name: 'Aluminio', density: 2700, nose: 'soft', color: '#c4cbd0' },
  { name: 'Goma', density: 1100, nose: 'rubber', color: '#e0603a' },
  { name: 'Hielo', density: 917, nose: 'fragile', color: '#cfe9f2' },
];

export interface Tip {
  readonly name: string;
  readonly drag: number;
  readonly bite: number;
  readonly tumble: number;
  /** Parte que llena del cilindro en el que cabe. */
  readonly fills: number;
}

/** Lo mismo con el orden. */
export const TIPS: readonly Tip[] = [
  { name: 'Redonda', drag: 0.35, bite: 1, tumble: 0.7, fills: 0.8 },
  { name: 'Puntiaguda', drag: 0.27, bite: 1, tumble: 2.2, fills: 0.6 },
  { name: 'Hueca', drag: 0.36, bite: 0.75, tumble: 1.4, fills: 0.75 },
  { name: 'Plana', drag: 0.5, bite: 0.85, tumble: 0.9, fills: 0.95 },
];

/** Una munición tal como viene. */
export interface Preset extends Omit<Ammo, 'nose'> {
  /** Nombres en PROJECTILES y en TIPS. */
  readonly projectile: string;
  readonly tip: string;
  /** kg de pólvora; 0, la empuja aire. */
  readonly powder: number;
  /** m del cañón con el que sale a esa velocidad. */
  readonly barrel: number;
}

const [LEAD, JACKET] = ['Plomo', 'Plomo con camisa de cobre'];
type Row = readonly [
  name: string,
  grams: number,
  millimetres: number,
  speed: number,
  projectile: string,
  tip: string,
  powder: number,
  barrel: number,
];
/** Las comunes: valores típicos de catálogo, en gramos, milímetros y m/s; cada marca varía algo. */
const COMMON: readonly Row[] = [
  ['.22 LR', 2.6, 5.7, 330, LEAD!, 'Redonda', 0.08, 450],
  ['.25 ACP', 3.2, 6.35, 230, JACKET!, 'Redonda', 0.1, 50],
  ['9 mm Parabellum', 8, 9.01, 360, JACKET!, 'Redonda', 0.4, 120],
  ['9 mm de punta hueca', 8, 9.01, 355, JACKET!, 'Hueca', 0.4, 120],
  ['.38 Special', 10.2, 9.07, 270, LEAD!, 'Redonda', 0.3, 150],
  ['.357 Magnum', 10.2, 9.07, 435, JACKET!, 'Hueca', 1, 150],
  ['.40 S&W', 11.7, 10.17, 300, JACKET!, 'Plana', 0.36, 100],
  ['.45 ACP', 14.9, 11.48, 255, JACKET!, 'Redonda', 0.35, 127],
  ['.44 Magnum', 15.6, 10.97, 440, JACKET!, 'Hueca', 1.5, 190],
  ['5,56 × 45 OTAN', 4, 5.7, 940, JACKET!, 'Puntiaguda', 1.66, 508],
  ['7,62 × 39', 7.9, 7.92, 715, JACKET!, 'Puntiaguda', 1.6, 415],
  ['7,62 × 51 OTAN', 9.5, 7.82, 840, JACKET!, 'Puntiaguda', 2.9, 610],
  ['.30-06', 9.7, 7.82, 890, JACKET!, 'Puntiaguda', 3.2, 610],
  ['.300 Winchester Magnum', 11.7, 7.82, 900, JACKET!, 'Puntiaguda', 4.6, 610],
  ['.338 Lapua Magnum', 16.2, 8.61, 900, JACKET!, 'Puntiaguda', 6, 690],
  ['.50 BMG', 42.8, 12.98, 890, JACKET!, 'Puntiaguda', 15, 1143],
  ['Calibre 12, bala única', 28, 18.5, 470, LEAD!, 'Plana', 2.3, 700],
];

const PLAIN = { drag: 0.3, bite: 1 } as const;
/** El orden se guarda en las partidas. */
export const AMMO: readonly Preset[] = [
  {
    ...{ name: 'Bola de goma', mass: 0.005, diameter: 0.018, speed: 120, tumble: 0.5, ...PLAIN },
    ...{ projectile: 'Goma', tip: 'Redonda', powder: 0, barrel: 0.5 },
  },
  {
    ...{ name: 'Balín de aire', mass: 0.0005, diameter: 0.0045, speed: 170, tumble: 0.5, ...PLAIN },
    ...{ projectile: 'Plomo', tip: 'Redonda', powder: 0, barrel: 0.4 },
  },
  {
    ...{ name: 'Lenta y pesada', mass: 0.008, diameter: 0.009, speed: 360, tumble: 0.7, ...PLAIN },
    ...{ projectile: JACKET!, tip: 'Redonda', powder: 0.0004, barrel: 0.12 },
  },
  {
    ...{
      name: 'Rápida y ligera',
      mass: 0.004,
      diameter: 0.0057,
      speed: 940,
      tumble: 2.4,
      ...PLAIN,
    },
    ...{ projectile: JACKET!, tip: 'Puntiaguda', powder: 0.00166, barrel: 0.508 },
  },
  {
    ...{
      name: 'De punta dura',
      mass: 0.0105,
      diameter: 0.00785,
      speed: 820,
      tumble: 1.2,
      ...PLAIN,
    },
    ...{ projectile: 'Acero', tip: 'Puntiaguda', powder: 0.0029, barrel: 0.61 },
  },
  ...COMMON.map(([name, grams, millimetres, speed, projectile, tip, powder, barrel]) => {
    const { drag, bite, tumble } = TIPS.find((one) => one.name === tip)!;
    return {
      ...{ name, speed, projectile, tip, drag, bite, tumble },
      mass: grams / 1000,
      diameter: millimetres / 1000,
      powder: powder / 1000,
      barrel: barrel / 1000,
    };
  }),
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
  'ballistic-gel': 'Gel balístico',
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
