/**
 * Disparos y explosiones, calculados muestra a muestra. Un estampido de verdad es, por este orden,
 * un golpe de presión de un milisegundo, el soplo de los gases y un fondo grave que se apaga; y
 * luego lo que devuelve la sala, que lo pone `rooms`.
 */

type Random = () => number;

/** Azar que se repite: el mismo disparo sale siempre igual. */
export function seeded(seed: number): Random {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** Muestras entre un cálculo y otro de lo que cambia despacio: hacerlo en todas daría un tirón. */
const BLOCK = 16;

/** Ruido que solo deja pasar lo que está por debajo de `cutoff(t)` Hz, con la fuerza `level(t)`. */
export function hiss(
  out: Float32Array,
  rate: number,
  random: Random,
  gain: number,
  cutoff: (t: number) => number,
  level: (t: number) => number,
): void {
  const own = new Float32Array(out.length);
  let [first, second, most] = [0, 0, 1e-9];
  let force = level(0);
  for (let from = 0; from < own.length; from += BLOCK) {
    const share = 1 - Math.exp((-2 * Math.PI * Math.min(cutoff(from / rate), rate * 0.45)) / rate);
    // Al bajar el corte pasa menos ruido: se compensa para que mande solo `level`.
    const even = 1 / Math.sqrt(share);
    const step = (level((from + BLOCK) / rate) - force) / BLOCK;
    const to = Math.min(from + BLOCK, own.length);
    for (let i = from; i < to; i++) {
      first += (random() * 2 - 1 - first) * share;
      second += (first - second) * share;
      const value = second * even * force;
      own[i] = value;
      if (value > most) most = value;
      else if (-value > most) most = -value;
      force += step;
    }
  }
  for (let i = 0; i < own.length; i++) out[i]! += (own[i]! / most) * gain;
}

/** La onda de presión: sube de golpe, cae en `length` s, y deja un vacío que se recupera. */
export function pulse(
  out: Float32Array,
  rate: number,
  start: number,
  length: number,
  gain: number,
): void {
  const from = Math.round(start * rate);
  for (let i = from; i < out.length; i++) {
    const t = (i - from) / rate / length;
    if (t > 8) return;
    out[i]! += gain * (1 - t) * Math.exp(-t);
  }
}

/** Un golpe grave, de `high` a `low` Hz. */
export function thump(
  out: Float32Array,
  rate: number,
  gain: number,
  [high, low]: readonly [number, number],
  lasts: number,
  rises = 0.002,
): void {
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    phase += (2 * Math.PI * (low + (high - low) * Math.exp(-t / (lasts * 0.5)))) / rate;
    out[i]! += gain * Math.sin(phase) * Math.exp(-t / lasts) * (1 - Math.exp(-t / rises));
  }
}

/** Satura un poco, como un micrófono o un oído, y lo deja a tope sin pasarse. */
export function finish(out: Float32Array, drive: number): Float32Array<ArrayBuffer> {
  let most = 1e-9;
  for (const value of out) most = Math.max(most, Math.abs(value));
  const scale = 0.95 / Math.tanh(drive);
  const last = out.length - 1;
  // Los últimos instantes se apagan, para que no acabe en un chasquido.
  return Float32Array.from(
    out,
    (value, i) =>
      Math.tanh((value / most) * drive) * scale * Math.min(1, (last - i) / (last * 0.15)),
  );
}

/** De 0 a 1, lo que da de sí una carga de pólvora: con 15 g, casi todo. */
export const powerOf = (grams: number) => Math.min(1, Math.cbrt(Math.max(0, grams)) / 2.5);

/** m/s desde los que una bala lleva su propio chasquido. */
const SOUND = 343;

/** Un disparo: `grams` de pólvora, o 0 si la empuja aire, y los m/s a los que sale la bala. */
export function gunshot(rate: number, grams: number, speed: number): Float32Array<ArrayBuffer> {
  const random = seeded(1 + Math.round(grams * 100) + Math.round(speed));
  const power = powerOf(grams);
  if (power === 0) {
    // Aire comprimido: un «pfft» seco, sin estampido.
    const out = new Float32Array(Math.round(rate * 0.22));
    hiss(
      out,
      rate,
      random,
      0.8,
      () => 5200,
      (t) => Math.exp(-t / 0.018),
    );
    hiss(
      out,
      rate,
      random,
      0.3,
      () => 1500,
      (t) => Math.exp(-t / 0.05),
    );
    thump(out, rate, 0.45, [260, 130], 0.018);
    return finish(out, 1);
  }
  const out = new Float32Array(Math.round(rate * (0.4 + 0.5 * power)));
  // El de la bala llega antes que el de la boca: por eso el de fusil suena a latigazo.
  const isFast = speed > SOUND;
  const wait = isFast ? 0.0016 : 0;
  if (isFast) {
    pulse(out, rate, 0, 0.00012, 0.75);
    pulse(out, rate, 0.0004, 0.00012, -0.7);
  }
  pulse(out, rate, wait, 0.0003 + 0.0011 * power, 1.5);
  // Los gases que salen detrás: primero muy agudos y enseguida más graves.
  const blow = 0.009 + 0.02 * power;
  hiss(
    out,
    rate,
    random,
    1,
    (t) => 700 + 9500 * Math.exp(-t / (0.012 + 0.012 * power)),
    (t) => (t < wait ? 0 : Math.exp(-t / blow)),
  );
  hiss(
    out,
    rate,
    random,
    0.35 + 0.35 * power,
    (t) => 260 + 900 * Math.exp(-t / 0.05),
    (t) => (1 - Math.exp(-t / 0.003)) * Math.exp(-t / (0.045 + 0.11 * power)),
  );
  thump(out, rate, 0.35 + 0.5 * power, [190 - 70 * power, 75 - 30 * power], 0.035 + 0.075 * power);
  return finish(out, 1.6 + power);
}

/** Lo que detona da un golpe seco; lo que arde de golpe, como la gasolina, empuja más despacio. */
export type BlastKind = 'detonation' | 'fireball';

/** Una explosión: `size`, de 0 a 1, lo grande que es. */
export function explosion(rate: number, size: number, kind: BlastKind): Float32Array<ArrayBuffer> {
  const random = seeded(77 + Math.round(size * 50) + (kind === 'fireball' ? 1000 : 0));
  const out = new Float32Array(Math.round(rate * (1.1 + 1.7 * size)));
  const isSharp = kind === 'detonation';
  const rises = isSharp ? 0.0015 : 0.022 + 0.035 * size;
  const swell = (t: number) => 1 - Math.exp(-t / rises);
  if (isSharp) {
    pulse(out, rate, 0, 0.0012 + 0.0055 * size, 1.7);
    hiss(
      out,
      rate,
      random,
      1,
      (t) => 500 + 8000 * Math.exp(-t / 0.02),
      (t) => Math.exp(-t / (0.02 + 0.035 * size)),
    );
  }
  // El cuerpo: un ruido que se va haciendo grave.
  hiss(
    out,
    rate,
    random,
    isSharp ? 0.75 : 1,
    (t) => 95 + (isSharp ? 1300 : 700) * Math.exp(-t / (0.1 + 0.18 * size)),
    (t) => swell(t) * Math.exp(-t / (0.14 + 0.32 * size)),
  );
  thump(out, rate, 0.65 + 0.35 * size, [105 - 35 * size, 34 - 8 * size], 0.14 + 0.3 * size, rises);
  // El retumbar, que sube y baja mientras se apaga.
  const [a, b] = [5 + random() * 3, 9 + random() * 4];
  hiss(
    out,
    rate,
    random,
    0.3 + 0.2 * size,
    () => 150 - 50 * size,
    (t) =>
      swell(t / 12) *
      Math.exp(-t / (0.35 + 0.55 * size)) *
      (0.65 + 0.2 * Math.sin(a * t) + 0.15 * Math.sin(b * t * 2)),
  );
  return finish(out, 2.2);
}
