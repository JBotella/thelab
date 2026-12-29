import type { BalloonModel, GasKind } from '@/entities/types';
import { LIMP } from '@/entities/chemistry/balloon';

/** g/mol */
const MOLAR: Readonly<Record<GasKind, number>> = {
  helium: 4,
  hydrogen: 2.02,
  air: 28.97,
  carbonic: 44.01,
};
/** J/(mol·K), y Pa de la atmósfera. La goma aprieta tan poco que no se cuenta. */
const R = 8.314;
const PRESSURE = 101_325;
/** Veces su volumen que aguanta antes de reventar. */
const LIMIT = 1.1;

/** m³ que ocupa cada mol. */
const molarVolume = (celsius: number, share = 1) => (R * (celsius + 273.15)) / (PRESSURE * share);
const ball = (radius: number) => (4 / 3) * Math.PI * radius ** 3;

export interface BalloonReading {
  /** m */
  readonly radius: number;
  /** mol de todos sus gases, y los que son de hidrógeno. */
  readonly moles: number;
  readonly hydrogen: number;
  /** De 0 a 1: a 1, lleno del todo. */
  readonly fill: number;
}

/** Globo: el gas que tiene ocupa lo que le toca a la presión de fuera, y el aire que aparta lo sube. */
export class Balloon {
  private readonly gases: Record<GasKind, number> = { helium: 0, hydrogen: 0, air: 0, carbonic: 0 };

  constructor(
    readonly model: BalloonModel,
    private celsius: number,
  ) {
    if (model.gas) this.gases[model.gas] = ball(model.radius) / molarVolume(celsius);
  }

  /** Le entra gas del recipiente en el que está puesto. */
  add(kind: GasKind, moles: number): void {
    this.gases[kind] += moles;
  }

  /** Parte de la presión normal que lo aprieta: en una campana de vacío, poca. */
  share = 1;

  set temperature(celsius: number) {
    this.celsius = celsius;
  }

  private get moles(): number {
    return Object.values(this.gases).reduce((sum, moles) => sum + moles, 0);
  }

  /** m³ */
  private get volume(): number {
    return this.moles * molarVolume(this.celsius, Math.max(this.share, 0.01));
  }

  get reading(): BalloonReading {
    const { moles, volume, model } = this;
    const radius = Math.cbrt((volume * 3) / (4 * Math.PI));
    return {
      radius: Math.max(radius, model.radius * LIMP),
      moles,
      hydrogen: this.gases.hydrogen,
      fill: volume / ball(model.radius),
    };
  }

  /** Lleva más de lo que aguanta. */
  get bursting(): boolean {
    return this.volume > ball(this.model.radius) * LIMIT;
  }

  /** N hacia arriba por cada m/s² de gravedad: el aire que aparta menos lo que pesa su gas. */
  lift(air: number): number {
    const gas = (Object.entries(this.gases) as [GasKind, number][]).reduce(
      (sum, [kind, moles]) => sum + (moles * MOLAR[kind]) / 1000,
      0,
    );
    return air * this.volume - gas;
  }
}

/** Con un gas más ligero que el aire: sube solo. */
export const isBuoyant = ({ gas }: BalloonModel) => gas === 'helium' || gas === 'hydrogen';
