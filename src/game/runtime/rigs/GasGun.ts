import type { Vec3 } from '@/core/math';
import { watchesGasGun } from '@/game/level/gasGun';
import {
  ballMass,
  fire,
  PROPELLANTS,
  strikeShield,
  type Hit,
  type Shield,
} from '@/systems/ballistics/gasGun';
import { after, digits, type Rig, type RigReading } from './Rig';

interface Target {
  readonly name: string;
  readonly shield: Shield;
}
export const TARGETS: readonly Target[] = [
  {
    name: 'Escudo de satélite: 1 mm, 10 cm de hueco y 3 mm',
    shield: { bumper: 0.001, gap: 0.1, wall: 0.003 },
  },
  { name: 'Una sola chapa, igual de pesada: 4 mm', shield: { wall: 0.004 } },
  { name: 'Bloque de 5 cm de aluminio', shield: { wall: 0.05 } },
];
const BALLS = [0.0032, 0.0064, 0.001] as const;
/** MPa. */
const CHARGES = [700, 300, 100] as const;
/** s de verdad por cada segundo que se ve, tras tocar. */
export const SLOWED = 1 / 60_000;
/** s desde el botón hasta que toca: el émbolo tiene que llegar antes. */
const WAITS = 0.5;

/** Cañón de gas ligero: un émbolo aplasta hidrógeno, y el hidrógeno empuja una bolita. */
export class GasGun implements Rig {
  gas = PROPELLANTS[0]!;
  charge: (typeof CHARGES)[number] = CHARGES[0];
  ball: (typeof BALLS)[number] = BALLS[0];
  target = TARGETS[0]!;
  /** s desde el golpe; negativo, aún no ha llegado. null: cargado. */
  age: number | null = null;
  shot: { readonly speed: number; readonly hit: Hit } | null = null;
  private curve: readonly (readonly [number, number])[] = [];
  /** Sube con cada disparo. */
  shots = 0;

  get hasHit(): boolean {
    return this.age !== null && this.age >= 0;
  }

  step(dt: number): void {
    if (this.age !== null) this.age += dt;
  }

  act(command: string): string | null {
    if (command === 'fire') {
      if (this.age !== null && this.age < 0) return null;
      const { speed, curve } = fire(this.gas, this.charge * 1e6, this.ball);
      this.curve = curve;
      this.shot = { speed, hit: strikeShield(this.target.shield, this.ball, speed) };
      this.age = -WAITS;
      this.shots++;
      return null;
    }
    this.reset();
    switch (command) {
      case 'gas':
        this.gas = after(PROPELLANTS, this.gas);
        return `${this.gas.name}.`;
      case 'charge':
        this.charge = after(CHARGES, this.charge);
        return `${this.charge} MPa: ${digits(this.charge * 10)} veces la presión del aire.`;
      case 'ball':
        this.ball = after(BALLS, this.ball);
        return `Bolita de ${digits(this.ball * 1000, 1)} mm.`;
      default:
        this.target = after(TARGETS, this.target);
        return `${this.target.name}.`;
    }
  }

  reset(): void {
    this.age = this.shot = null;
    this.curve = [];
  }

  watches(eye: Vec3): boolean {
    return watchesGasGun(eye);
  }

  private get verdict(): string | undefined {
    if (!this.hasHit || !this.shot) return undefined;
    const { hit, speed } = this.shot;
    const isDouble = this.target.shield.bumper !== undefined;
    if (hit.damage === 'holed')
      return isDouble && speed < 5000
        ? 'Lo atraviesa: va demasiado despacio para hacerse polvo en la primera chapa, y llega entera a la segunda.'
        : 'Lo atraviesa de lado a lado.';
    if (hit.damage === 'spalled')
      return 'No pasa, pero por detrás salta metralla: dentro de la nave haría el mismo daño.';
    return isDouble
      ? 'Parada: la primera chapa la hace polvo, y la nube llega abierta a la segunda.'
      : `Parada: deja un cráter de ${digits(hit.crater! * 1000, 1)} mm.`;
  }

  read(): RigReading {
    const { shot, verdict, ball } = this;
    const grams = ballMass(ball) * 1000;
    const joules = shot && (ballMass(ball) * shot.speed ** 2) / 2;
    return {
      title: this.target.name,
      rows: [
        ['Empuja', `${this.gas.name.toLowerCase()} a ${this.charge} MPa`],
        ['Bolita', `${digits(ball * 1000, 1)} mm, ${digits(grams, grams < 0.01 ? 4 : 2)} g`],
        ...(shot && this.hasHit
          ? ([
              ['Velocidad', `${digits(shot.speed / 1000, 2)} km/s`],
              ['Energía', `${digits(joules!)} J`],
              ['Para hasta', `bolitas de ${digits(shot.hit.stops * 1000, 1)} mm a esa velocidad`],
            ] as const)
          : []),
      ],
      chart: {
        label: 'Velocidad a lo largo del tubo',
        x: 'm',
        y: 'km/s',
        lines: [this.hasHit ? this.curve.map(([x, speed]) => [x, speed / 1000] as const) : []],
      },
      ...(verdict && { verdict }),
      note: 'Un gas no empuja mucho más deprisa que su propio sonido, y en el hidrógeno el sonido va más de 3 veces más rápido que en los gases de la pólvora. La Estación Espacial da vueltas a 7,7 km/s.',
    };
  }
}
