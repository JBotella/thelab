/** Gas que empuja, ya comprimido y caliente: kg/mol, K y el exponente de su expansión. */
export interface Propellant {
  readonly name: string;
  readonly molar: number;
  readonly kelvin: number;
  readonly gamma: number;
}
export const PROPELLANTS: readonly Propellant[] = [
  { name: 'Hidrógeno', molar: 0.002016, kelvin: 2500, gamma: 1.4 },
  { name: 'Helio', molar: 0.0040026, kelvin: 2500, gamma: 5 / 3 },
  { name: 'Pólvora sola', molar: 0.0235, kelvin: 2900, gamma: 1.25 },
];
/** m/s del sonido dentro de ese gas. Nada empuja una bala mucho más deprisa. */
export const soundIn = ({ molar, kelvin, gamma }: Propellant): number =>
  Math.sqrt((gamma * 8.314 * kelvin) / molar);

/** m de diámetro y de largo del tubo, y kg del taco de plástico que lleva la bolita. */
export const BORE = 0.00762;
export const BARREL = 2;
export const SABOT = 4e-4;
/** kg/m³ del aluminio. */
export const ALUMINIUM = 2700;
export const ballMass = (diameter: number): number => (ALUMINIUM * Math.PI * diameter ** 3) / 6;

/**
 * La velocidad a lo largo del tubo. Al gas le cuesta seguir a la bala: cuanto más se acerca esta a la
 * velocidad del sonido en él, menos empuja.
 */
export function fire(
  gas: Propellant,
  pressure: number,
  diameter: number,
): { readonly speed: number; readonly curve: readonly (readonly [number, number])[] } {
  const mass = SABOT + ballMass(diameter);
  const area = (Math.PI / 4) * BORE ** 2;
  const sound = soundIn(gas);
  const power = (2 * gas.gamma) / (gas.gamma - 1);
  const curve: (readonly [number, number])[] = [[0, 0]];
  const dt = 1e-7;
  let [x, speed] = [0, 0];
  while (x < BARREL) {
    const left = Math.max(0, 1 - ((gas.gamma - 1) * speed) / (2 * sound));
    speed += ((pressure * area * left ** power) / mass) * dt;
    x += speed * dt;
    if (x >= (curve.length * BARREL) / 60) curve.push([x, speed]);
  }
  return { speed, curve };
}

/** Dos chapas de aluminio 6061-T6, o una; en m. */
export interface Shield {
  readonly wall: number;
  /** La de delante, y lo que las separa. */
  readonly bumper?: number;
  readonly gap?: number;
}
export type Damage = 'holed' | 'spalled' | 'cratered';
export interface Hit {
  readonly damage: Damage;
  /** m de hondo del cráter en una placa muy gruesa (Cour-Palais); null con dos chapas. */
  readonly crater: number | null;
  /** m de la bolita más grande que ese escudo para a esa velocidad. */
  readonly stops: number;
}
/** Dureza Brinell, y miles de psi que aguanta antes de ceder. */
const HARDNESS = 95;
const YIELD = 40;
const SOUND = 5050;

/** m de hondo del cráter que deja en aluminio. Ecuación de Cour-Palais. */
export const craterDepth = (diameter: number, speed: number): number =>
  (5.24 * (diameter * 100) ** (19 / 18) * HARDNESS ** -0.25 * (speed / SOUND) ** (2 / 3)) / 100;

/** m de la bolita de aluminio que justo para un escudo de dos chapas. Ecuación de Christiansen. */
export function whippleLimit({ wall, bumper = 0, gap = 0 }: Shield, speed: number): number {
  const [tw, tb, s, density, km] = [wall * 100, bumper * 100, gap * 100, 2.7, speed / 1000];
  const slow = (v: number) =>
    ((tw * (YIELD / 40) ** 0.5 + tb) / (0.6 * density ** 0.5 * v ** (2 / 3))) ** (18 / 19);
  const fast = (v: number) =>
    3.918 *
    tw ** (2 / 3) *
    density ** (-1 / 3 - 1 / 9) *
    v ** (-2 / 3) *
    s ** (1 / 3) *
    (YIELD / 70) ** (1 / 3);
  // Despacio llega entera; a partir de 3 km/s se va rompiendo, y a 7 ya es polvo y líquido.
  if (km <= 3) return slow(Math.max(km, 0.1)) / 100;
  if (km >= 7) return fast(km) / 100;
  return (slow(3) + ((fast(7) - slow(3)) * (km - 3)) / 4) / 100;
}

export function strikeShield(shield: Shield, diameter: number, speed: number): Hit {
  if (shield.bumper !== undefined) {
    const stops = whippleLimit(shield, speed);
    return { crater: null, stops, damage: diameter > stops ? 'holed' : 'cratered' };
  }
  const crater = craterDepth(diameter, speed);
  // La atraviesa si no llega a 1,8 cráteres de gruesa; hasta 2,2, salta metralla por detrás.
  const damage =
    shield.wall < 1.8 * crater ? 'holed' : shield.wall < 2.2 * crater ? 'spalled' : 'cratered';
  const stops = diameter * (shield.wall / (1.8 * crater)) ** (18 / 19);
  return { crater, stops, damage };
}
