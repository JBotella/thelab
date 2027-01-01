/** Gas a temperatura de sala: kg/mol y el exponente de su expansión. */
export interface Gas {
  readonly name: string;
  readonly molar: number;
  readonly gamma: number;
}
export const AIR: Gas = { name: 'Aire', molar: 0.02897, gamma: 1.4 };
export const HELIUM: Gas = { name: 'Helio', molar: 0.0040026, gamma: 5 / 3 };
const KELVIN = 293;
/** Pa de la sala. */
export const ROOM_PRESSURE = 101_325;
export const soundOf = ({ molar, gamma }: Gas): number =>
  Math.sqrt((gamma * 8.314 * KELVIN) / molar);

/** Presión detrás de la onda, respecto a la de la sala, al romperse la membrana. Fórmula exacta. */
export function shockStrength(driver: Gas, ratio: number): number {
  const [g1, g4] = [AIR.gamma, driver.gamma];
  const needs = (p: number) => {
    const slowed =
      ((g4 - 1) * (soundOf(AIR) / soundOf(driver)) * (p - 1)) /
      Math.sqrt(2 * g1 * (2 * g1 + (g1 + 1) * (p - 1)));
    return slowed >= 1 ? Infinity : p * (1 - slowed) ** ((-2 * g4) / (g4 - 1));
  };
  let [low, high] = [1, ratio];
  for (let i = 0; i < 60; i++) {
    const middle = (low + high) / 2;
    if (needs(middle) < ratio) low = middle;
    else high = middle;
  }
  return low;
}
/** Veces la velocidad del sonido a las que va una onda así. */
export const machOf = (strength: number): number =>
  Math.sqrt(((AIR.gamma + 1) / (2 * AIR.gamma)) * (strength - 1) + 1);
/** Presión al rebotar en una pared, respecto a la de la sala. */
export const reflected = (strength: number): number =>
  (strength * ((3 * AIR.gamma - 1) * strength - (AIR.gamma - 1))) /
  ((AIR.gamma - 1) * strength + AIR.gamma + 1);

const CELLS = 500;
/** Parte de lo que puede avanzar una onda en un paso. */
const COURANT = 0.8;

/** Un tubo cerrado por los dos lados, con una membrana que separa el gas a presión del aire. */
export class ShockTube {
  readonly cells = CELLS;
  /** kg/m³, kg/(m²·s) y J/m³ de cada tramo, y 1/(γ−1) de su gas. */
  private readonly mass = new Float64Array(CELLS + 2);
  private readonly push = new Float64Array(CELLS + 2);
  private readonly energy = new Float64Array(CELLS + 2);
  private readonly soft = new Float64Array(CELLS + 2);
  private readonly flows = [0, 1, 2].map(() => new Float64Array(CELLS + 1));
  private readonly speeds = new Float64Array(CELLS + 2);
  private readonly pressures = new Float64Array(CELLS + 2);
  time = 0;

  constructor(
    private readonly length: number,
    private readonly membrane: number,
    driver: Gas,
    ratio: number,
  ) {
    for (let i = 1; i <= CELLS; i++) {
      const isDriver = ((i - 0.5) / CELLS) * length < membrane;
      const gas = isDriver ? driver : AIR;
      const pressure = ROOM_PRESSURE * (isDriver ? ratio : 1);
      this.mass[i] = (pressure * gas.molar) / (8.314 * KELVIN);
      this.soft[i] = 1 / (gas.gamma - 1);
      this.energy[i] = pressure * this.soft[i]!;
    }
    this.fill();
  }

  /** Presión de un tramo, contando desde 0, en Pa por encima de la de la sala. */
  over(i: number): number {
    return this.pressures[i + 1]! - ROOM_PRESSURE;
  }
  /** Pa de más sobre la pared del fondo. */
  get atWall(): number {
    return this.over(CELLS - 1);
  }
  get massTotal(): number {
    return this.mass.slice(1, CELLS + 1).reduce((sum, one) => sum + one, 0);
  }

  /** Los extremos devuelven lo que llega, y se calculan velocidad y presión. */
  private fill(): void {
    for (const [ghost, next] of [
      [0, 1],
      [CELLS + 1, CELLS],
    ] as const) {
      this.mass[ghost] = this.mass[next]!;
      this.push[ghost] = -this.push[next]!;
      this.energy[ghost] = this.energy[next]!;
      this.soft[ghost] = this.soft[next]!;
    }
    for (let i = 0; i < CELLS + 2; i++) {
      const speed = this.push[i]! / this.mass[i]!;
      this.speeds[i] = speed;
      this.pressures[i] = (this.energy[i]! - 0.5 * this.push[i]! * speed) / this.soft[i]!;
    }
  }

  step(seconds: number): void {
    const wide = this.length / CELLS;
    let left = seconds;
    const sound = (i: number) =>
      Math.sqrt(((1 + 1 / this.soft[i]!) * this.pressures[i]!) / this.mass[i]!);
    while (left > 1e-12) {
      let fastest = 0;
      for (let i = 1; i <= CELLS; i++)
        fastest = Math.max(fastest, Math.abs(this.speeds[i]!) + sound(i));
      const dt = Math.min(left, (COURANT * wide) / fastest);
      const [masses, pushes, energies] = this.flows as [Float64Array, Float64Array, Float64Array];
      for (let i = 0; i <= CELLS; i++) {
        const [u, v] = [this.speeds[i]!, this.speeds[i + 1]!];
        const [a, c] = [sound(i), sound(i + 1)];
        const [p, q] = [this.pressures[i]!, this.pressures[i + 1]!];
        const back = Math.min(0, u - a, v - c);
        const front = Math.max(0, u + a, v + c);
        const mix = (here: number, there: number, flowHere: number, flowThere: number) =>
          (front * flowHere - back * flowThere + back * front * (there - here)) / (front - back);
        masses[i] = mix(this.mass[i]!, this.mass[i + 1]!, this.push[i]!, this.push[i + 1]!);
        pushes[i] = mix(
          this.push[i]!,
          this.push[i + 1]!,
          this.push[i]! * u + p,
          this.push[i + 1]! * v + q,
        );
        energies[i] = mix(
          this.energy[i]!,
          this.energy[i + 1]!,
          (this.energy[i]! + p) * u,
          (this.energy[i + 1]! + q) * v,
        );
      }
      const share = dt / wide;
      let before = this.soft[0]!;
      for (let i = 1; i <= CELLS; i++) {
        this.mass[i]! -= share * (masses[i]! - masses[i - 1]!);
        this.push[i]! -= share * (pushes[i]! - pushes[i - 1]!);
        this.energy[i]! -= share * (energies[i]! - energies[i - 1]!);
        // La frontera entre los dos gases se mueve con ellos.
        const [u, here] = [this.speeds[i]!, this.soft[i]!];
        const slope = u > 0 ? here - before : this.soft[i + 1]! - here;
        before = here;
        this.soft[i] = here - share * u * slope;
      }
      this.fill();
      left -= dt;
      this.time += dt;
    }
  }

  /** m del principio al frente de la onda, o null si ya ha rebotado. */
  get front(): number | null {
    if (this.atWall > 200) return null;
    for (let i = CELLS; i > 0; i--)
      if (this.pressures[i]! > ROOM_PRESSURE + 200) return ((i - 0.5) / CELLS) * this.length;
    return this.membrane;
  }
}
