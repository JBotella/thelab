/** Dos maneras de lanzar con electricidad un proyectil, desde el mismo banco de condensadores. */

const MU0 = 4e-7 * Math.PI;

/** Un disparo ya calculado. */
export interface Launch {
  /** m/s al salir, y s que ha tardado en recorrer el cañón. */
  readonly speed: number;
  readonly lasts: number;
  /** Parte de la energía del banco que se lleva el proyectil. */
  readonly share: number;
  /** A como mucho, y N como mucho. */
  readonly current: number;
  readonly force: number;
  /** m/s cada vez más adelante en el cañón, a tramos iguales. */
  readonly speeds: readonly number[];
}

/** kg de los dos proyectiles. */
export const SLUG = 0.05;
export const BARREL = 4;
/** m/s con los que entran los dos, de un soplo de aire: quieto, se soldaría a los raíles. */
export const PUFF = 25;
/** Tramos de la curva de velocidad. */
const TRAMOS = 40;

/**
 * Cañón de raíl. La corriente va por un raíl, cruza el proyectil y vuelve por el otro; el campo que
 * deja entre los dos la empuja: F = ½ · L′ · I². Los condensadores se descargan en un circuito cuya
 * inductancia y resistencia crecen según avanza.
 */
export const RAIL = {
  /** F del banco, H de los cables, Ω de los cables. */
  capacity: 0.02,
  loose: 3e-6,
  resists: 0.45e-3,
  /** H y Ω de los raíles por m. */
  gradient: 0.5e-6,
  along: 0.1e-3,
  /** V que se pierden en el arco entre el proyectil y los raíles. */
  arc: 30,
  /** N de roce. */
  rubs: 120,
} as const;

export function railShot(energy: number, mass = SLUG): Launch {
  const { capacity, loose, resists, gradient, along, arc, rubs } = RAIL;
  let volts = Math.sqrt((2 * energy) / capacity);
  let [current, x, v, time] = [0, 0, PUFF, 0];
  let [most, hardest] = [0, 0];
  const speeds = [PUFF];
  const dt = 2e-6;
  while (x < BARREL && time < 0.1) {
    const drop = current * (resists + along * x + gradient * v) + (current > 0 ? arc : 0);
    current += ((volts - drop) / (loose + gradient * x)) * dt;
    // El arco se apaga cuando la corriente llega a cero: no vuelve atrás.
    if (current < 0) current = 0;
    // Agotado el banco, un diodo deja que la corriente siga dando vueltas.
    volts = Math.max(0, volts - (current / capacity) * dt);
    const pushes = 0.5 * gradient * current ** 2;
    const force = pushes > rubs ? pushes - rubs : v > 0 ? -rubs : 0;
    v = Math.max(0, v + (force / mass) * dt);
    x += v * dt;
    time += dt;
    most = Math.max(most, current);
    hardest = Math.max(hardest, pushes);
    if (x >= (speeds.length * BARREL) / TRAMOS) speeds.push(v);
  }
  const speed = x >= BARREL ? v : 0;
  return {
    ...{ speed, lasts: time, current: most, force: hardest, speeds },
    share: Math.max(0, 0.5 * mass * (speed ** 2 - PUFF ** 2)) / energy,
  };
}

/**
 * Cañón de bobinas. Cada una tira de un proyectil de hierro y se apaga cuando llega a su centro. El
 * hierro se satura: por encima de unos 2 T, más corriente apenas tira más.
 */
export const COILS = {
  count: 20,
  /** m de cada una y de su agujero, y vueltas. */
  long: 0.07,
  bore: 0.026,
  turns: 60,
  /** Parte de la energía de su condensador que llega a campo; el resto calienta el cobre. */
  fills: 0.3,
  /** s que tarda en subir la corriente. */
  rises: 90e-6,
  /** A/m y T del hierro saturado, y kg/m³. */
  magnet: 1.7e6,
  saturates: 2,
  iron: 7870,
} as const;

export function coilShot(energy: number, mass = SLUG): Launch {
  const { count, long, bore, turns, fills, rises, magnet, saturates, iron } = COILS;
  const room = (Math.PI / 4) * bore ** 2 * long;
  // La energía de un campo B es B²/2μ₀ por m³.
  const peak = Math.sqrt((2 * MU0 * fills * (energy / count)) / room);
  const volume = mass / iron;
  let [v, time, hardest] = [PUFF, 0, 0];
  const gap = BARREL / count;
  const at = [PUFF];
  for (let i = 0; i < count; i++) {
    // Tiempo que el proyectil está entrando: si pasa deprisa, la corriente no llega a subir.
    const slow = (1.7 * long) / v;
    const field = peak * (1 - Math.exp(-slow / rises));
    const pulls =
      field > saturates
        ? magnet * volume * (field - saturates / 2)
        : (magnet * volume * field ** 2) / (2 * saturates);
    const before = v;
    v = Math.sqrt(v ** 2 + (2 * pulls) / mass);
    hardest = Math.max(hardest, pulls / long);
    time += long / ((before + v) / 2) + (gap - long) / v;
    at.push(v);
  }
  const speeds = Array.from(
    { length: TRAMOS + 1 },
    (_, i) => at[Math.floor((i * count) / TRAMOS)]!,
  );
  return {
    ...{ speed: v, lasts: time, force: hardest, speeds },
    current: (peak * long) / (MU0 * turns),
    share: (0.5 * mass * (v ** 2 - PUFF ** 2)) / energy,
  };
}
