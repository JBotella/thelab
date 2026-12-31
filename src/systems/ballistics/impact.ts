import type { Ammo, Plate } from '@/entities/ballistics/data';

/** m/s por debajo de los que en algo blando ya no avanza. */
const STUCK = 60;
/** Lo que frena algo blando a una bala que va derecha. */
const STRAIGHT = 0.7;
/** J por mm de grosor que hacen añicos un cristal. */
const SHATTERS = 1.2;
/** Lo que ayuda a entrar la forma y la dureza de la punta. */
const BITES = {
  rubber: { metal: 0.02, soft: 0.02, brittle: 0.05, fabric: 0.02, gel: 1 },
  fragile: { metal: 0.1, soft: 0.3, brittle: 0.6, fabric: 0.1, gel: 1 },
  soft: { metal: 1, soft: 1, brittle: 1, fabric: 1, gel: 1 },
  hard: { metal: 2, soft: 1.3, brittle: 2, fabric: 4, gel: 1 },
  carbide: { metal: 3, soft: 1.3, brittle: 2.5, fabric: 5, gel: 1 },
} as const;

const area = (diameter: number) => (Math.PI * diameter ** 2) / 4;
export const energyOf = (mass: number, speed: number) => (mass * speed ** 2) / 2;

/** m/s tras volar unos metros por el aire, de densidad `air`. */
export const afterAir = (
  { mass, diameter, drag }: Ammo,
  speed: number,
  metres: number,
  air: number,
) => speed * Math.exp((-air * drag * area(diameter) * metres) / (2 * mass));

/** m en los que el gel deja una bala a la tercera parte de su velocidad. */
export const gelReach = ({ mass, diameter, tumble }: Ammo, density: number) =>
  (2 * mass) / (density * tumble * area(diameter));

export interface Impact {
  /** m/s con los que entra y con los que sale; 0 si se queda dentro o rebota. */
  readonly enters: number;
  readonly leaves: number;
  /** m que ha entrado, como mucho el grosor. */
  readonly depth: number;
  /** J que se queda la placa. */
  readonly absorbed: number;
  readonly through: boolean;
  readonly shattered: boolean;
}

/** Lo que pasa al dar en una placa de `thickness` m. */
export function strike(ammo: Ammo, plate: Plate, thickness: number, speed: number): Impact {
  const { mass, diameter, nose, tumble, bite: shape } = ammo;
  const energy = energyOf(mass, speed);
  const done = (leaves: number, depth: number, shattered = false): Impact => ({
    enters: speed,
    leaves,
    depth: Math.min(depth, thickness),
    absorbed: energy - energyOf(mass, leaves),
    through: leaves > 0,
    shattered,
  });
  if (plate.kind === 'gel') {
    // Frena como el agua: en cada tramo pierde la misma parte de lo que lleva.
    const reach = gelReach(ammo, plate.density);
    const leaves = speed * Math.exp(-thickness / reach);
    return leaves > STUCK
      ? done(leaves, thickness)
      : done(0, reach * Math.log(Math.max(speed / STUCK, 1)));
  }
  const [calibre, thick] = [diameter * 1000, thickness * 1000];
  // En la madera, la que da vueltas también se frena mucho antes.
  const turning = plate.kind === 'soft' ? Math.max(1, tumble / STRAIGHT) : 1;
  const bite = (BITES[nose][plate.kind] * shape) / turning;
  if (plate.kind === 'brittle' && energy > SHATTERS * thick) {
    const spent = Math.min(
      energy,
      Math.max(SHATTERS * thick, (plate.toughness * calibre ** 1.5 * thick ** 1.4) / bite),
    );
    return done(Math.sqrt((2 * (energy - spent)) / mass), thickness, true);
  }
  const cost = (plate.toughness * calibre ** 1.5 * thick ** 1.4) / bite;
  // Lo que le sobra se lo lleva (Recht e Ipson).
  if (energy > cost) return done(Math.sqrt((2 * (energy - cost)) / mass), thickness);
  const depth = ((energy * bite) / (plate.toughness * calibre ** 1.5)) ** (1 / 1.4) / 1000;
  return done(0, depth);
}

/** m que sube un péndulo de `block` kg al que se le clava una bala. */
export const swingHeight = (mass: number, block: number, speed: number, gravity: number) =>
  ((mass * speed) / (mass + block)) ** 2 / (2 * gravity);

/** kPa de más de una onda de choque a `metres` de `grams` de TNT, al aire (Sadovski). */
export function overpressure(grams: number, metres: number): number {
  const [w, r] = [Math.cbrt(grams / 1000), Math.max(metres, 0.05)];
  return 84 * (w / r) + 270 * (w / r) ** 2 + 700 * (w / r) ** 3;
}
