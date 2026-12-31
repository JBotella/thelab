import { finish, hiss, pulse, seeded, thump } from './blasts';

/** Una máquina de madera grande, muestra a muestra: lo que suena de golpe en la catapulta. */
export type Knock = 'latch' | 'whip' | 'thud' | 'clonk' | 'ratchet';

/** Un trozo de madera que resuena a esos Hz: cada parte se apaga a su aire. */
function ring(
  out: Float32Array,
  rate: number,
  start: number,
  gain: number,
  notes: readonly (readonly [hertz: number, share: number, lasts: number])[],
): void {
  const from = Math.round(start * rate);
  for (const [hertz, share, lasts] of notes) {
    const turn = (2 * Math.PI * hertz) / rate;
    for (let i = from; i < out.length; i++) {
      const t = (i - from) / rate;
      if (t > lasts * 7) break;
      const starts = 1 - Math.exp(-t / 0.0006);
      out[i]! += gain * share * Math.sin(turn * (i - from)) * Math.exp(-t / lasts) * starts;
    }
  }
}

const BEAM = [
  [92, 1, 0.09],
  [214, 0.6, 0.05],
  [487, 0.35, 0.025],
] as const;
const PEG = [
  [640, 1, 0.012],
  [1130, 0.5, 0.008],
] as const;
/** s entre dos dientes del torno. */
const TOOTH = 0.085;

export function knock(rate: number, kind: Knock): Float32Array<ArrayBuffer> {
  const random = seeded(kind.length * 31 + kind.charCodeAt(0));
  const out = new Float32Array(
    Math.round(rate * { latch: 0.5, whip: 0.45, thud: 0.9, clonk: 0.6, ratchet: 0.75 }[kind]),
  );
  switch (kind) {
    // El gancho que salta, y la viga que da el tirón.
    case 'latch':
      ring(out, rate, 0, 0.7, PEG);
      hiss(
        out,
        rate,
        random,
        0.3,
        () => 2600,
        (t) => Math.exp(-t / 0.01),
      );
      ring(out, rate, 0.028, 1, BEAM);
      break;
    // La honda que se abre: un latigazo, y el aire que arrastra.
    case 'whip':
      pulse(out, rate, 0.03, 0.0004, 0.9);
      hiss(
        out,
        rate,
        random,
        0.7,
        (t) => 900 + 3800 * Math.exp(-(((t - 0.03) / 0.03) ** 2)),
        (t) => (t < 0.03 ? (t / 0.03) ** 2 : Math.exp(-(t - 0.03) / 0.07)),
      );
      break;
    // Muchos kilos que se clavan en la tierra, y los terrones que saltan.
    case 'thud':
      thump(out, rate, 1, [105, 44], 0.13);
      hiss(
        out,
        rate,
        random,
        0.6,
        (t) => 240 + 900 * Math.exp(-t / 0.02),
        (t) => Math.exp(-t / 0.06),
      );
      hiss(
        out,
        rate,
        random,
        0.12,
        () => 1400,
        (t) => (t < 0.1 ? 0 : Math.exp(-(t - 0.1) / 0.16)),
      );
      break;
    // El cajón del contrapeso que llega abajo y tira de sus barras.
    case 'clonk':
      ring(out, rate, 0, 1, BEAM);
      thump(out, rate, 0.7, [120, 58], 0.09);
      for (let i = 0; i < 9; i++)
        ring(out, rate, 0.02 + random() * 0.22, 0.05 + random() * 0.1, PEG);
      break;
    // El torno, diente a diente.
    case 'ratchet':
      for (let i = 0; i < 7; i++) {
        ring(out, rate, i * TOOTH + random() * 0.01, 0.7 + random() * 0.3, PEG);
        ring(out, rate, i * TOOTH + 0.004, 0.25, BEAM);
      }
      break;
  }
  return finish(out, 1.2);
}
