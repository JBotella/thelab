/** m/s² */
const G = 9.81;
/** Lo más que acelera la mesa. */
const MOST = 2 * G;

export interface Shake {
  /** m que se ha movido el suelo, y m/s². */
  readonly offset: number;
  readonly acceleration: number;
}

/** Cada onda del terremoto: su frecuencia respecto a la principal, su parte y por dónde empieza. */
const WAVES = [
  [0.42, 0.3, 0.3],
  [0.71, 0.45, 1.9],
  [1, 0.6, 4.1],
  [1.37, 0.35, 2.6],
  [1.93, 0.2, 5.2],
] as const;
/** s que dura, con lo que tarda en volver a empezar. */
const LASTS = 16;

/**
 * El suelo en un momento. `amplitude`: m que se aparta. Con `quake`, muchas ondas a la vez que
 * crecen y se apagan.
 */
export function shakeAt(time: number, frequency: number, amplitude: number, quake: boolean): Shake {
  if (frequency <= 0) return { offset: 0, acceleration: 0 };
  const turn = 2 * Math.PI * frequency;
  // La mesa no da más de sí: a mucha frecuencia, el vaivén es más corto.
  const reach = Math.min(amplitude, MOST / turn ** 2);
  if (!quake) {
    // Empieza poco a poco, sin tirones.
    const ease = Math.min(1, time * frequency * 0.5);
    return {
      offset: reach * ease * Math.sin(turn * time),
      acceleration: -reach * ease * turn ** 2 * Math.sin(turn * time),
    };
  }
  const now = time % LASTS;
  // Llega de golpe y se va despacio.
  const envelope = Math.min(1, now / 1.5) * Math.exp(-Math.max(0, now - 5) / 2.5);
  let [offset, acceleration] = [0, 0];
  for (const [ratio, share, start] of WAVES) {
    const w = turn * ratio;
    offset += reach * share * envelope * Math.sin(w * now + start);
    acceleration -= reach * share * envelope * w ** 2 * Math.sin(w * now + start);
  }
  return { offset, acceleration };
}

/** Intensidad de Mercalli, de 1 a 12, de lo más que ha acelerado el suelo, en m/s² (Wald, 1999). */
export function mercalli(acceleration: number): number {
  const gal = acceleration * 100;
  if (gal <= 1) return 1;
  const strong = 3.66 * Math.log10(gal) - 1.66;
  const weak = 2.2 * Math.log10(gal) + 1;
  return Math.min(12, Math.max(1, strong > 5 ? strong : weak));
}

/** Hz a los que se balancea un edificio de esos pisos: la regla de los arquitectos. */
export const swayPitch = (floors: number): number => 10 / floors;

/** m de cada piso. */
export const STOREY = 3;

/**
 * Un edificio que se balancea, visto como un péndulo del revés. Con contrapeso arriba lleva otro
 * péndulo que va a su mismo paso y le quita el vaivén.
 */
export class Sway {
  /** Lo que se aparta arriba respecto a su pie, en m, y a qué velocidad. */
  top = 0;
  private speed = 0;
  damper = 0;
  private damperSpeed = 0;

  constructor(
    private readonly floors: number,
    private readonly damping: number,
    private readonly hasDamper: boolean,
  ) {}

  /** `ground`: m/s² del suelo. */
  step(dt: number, ground: number): void {
    const w = 2 * Math.PI * swayPitch(this.floors);
    const parts = Math.max(1, Math.ceil(dt * w * 6));
    const h = dt / parts;
    // El contrapeso pesa la vigésima parte.
    const [share, tuned, brake] = [0.05, w / 1.05, 0.13];
    for (let i = 0; i < parts; i++) {
      const link = this.hasDamper
        ? tuned ** 2 * (this.damper - this.top) +
          2 * brake * tuned * (this.damperSpeed - this.speed)
        : 0;
      const pull = -(w ** 2) * this.top - 2 * this.damping * w * this.speed - 1.3 * ground;
      this.speed += (pull + share * link) * h;
      this.damperSpeed += (-link - 1.3 * ground) * h;
      this.top += this.speed * h;
      this.damper += this.damperSpeed * h;
    }
  }
}
