/** Lo que hay en la cubeta. */
export type Scene = 'point' | 'pair' | 'plane' | 'slit' | 'slits' | 'shelf' | 'mirror';

export const COLUMNS = 150;
export const ROWS = 100;
/** m/s de una onda en poca agua; en lo menos hondo va más despacio. */
export const WAVE_SPEED = 0.28;
const SHALLOW = 0.55;
/** Celdas de la orilla que se tragan las ondas, para que no vuelvan. */
const SHORE = 14;
/** Por segundo, lo que pierde el agua. */
const LOSS = 0.6;

/** Superficie de una cubeta de ondas: la ecuación de ondas en una cuadrícula. */
export class RippleTank {
  height = new Float32Array(COLUMNS * ROWS);
  private before = new Float32Array(COLUMNS * ROWS);
  private next = new Float32Array(COLUMNS * ROWS);
  readonly walls = new Uint8Array(COLUMNS * ROWS);
  /** Velocidad de cada celda respecto a la de lo hondo. */
  readonly speed = new Float32Array(COLUMNS * ROWS).fill(1);
  private readonly fade = new Float32Array(COLUMNS * ROWS);
  private readonly sources: number[] = [];
  private phase = 0;

  /** `cell`: m que mide el lado de una celda. */
  constructor(
    readonly scene: Scene,
    readonly cell: number,
  ) {
    const at = (x: number, y: number) => y * COLUMNS + x;
    const middle = ROWS / 2;
    const line = (x: number) => {
      for (let y = 1; y < ROWS - 1; y++) this.sources.push(at(x, y));
    };
    if (scene === 'point') this.sources.push(at(COLUMNS / 2, middle));
    if (scene === 'pair') this.sources.push(at(30, middle - 14), at(30, middle + 14));
    if (scene === 'plane') line(SHORE);
    if (scene === 'slit' || scene === 'slits') {
      line(SHORE);
      const gaps = scene === 'slit' ? [0] : [-13, 13];
      for (let y = 0; y < ROWS; y++) {
        if (gaps.some((gap) => Math.abs(y - middle - gap) <= 3)) continue;
        this.walls[at(46, y)] = this.walls[at(47, y)] = 1;
      }
    }
    if (scene === 'shelf') line(SHORE);
    if (scene === 'mirror') line(SHORE);
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLUMNS; x++) {
        const i = at(x, y);
        // El escalón va en diagonal: al entrar en él, las olas cambian de dirección.
        if (scene === 'shelf' && x > 50 + y * 0.6) this.speed[i] = SHALLOW;
        // Un espejo redondo, de 90 celdas de radio: junta las olas a 45.
        if (scene === 'mirror' && x > 122 - (y - middle) ** 2 / 180) this.walls[i] = 1;
        const isLine = this.sources.length > 2;
        const edges = [COLUMNS - 1 - x, x, ...(isLine ? [] : [y, ROWS - 1 - y])];
        const edge = Math.max(0, SHORE - Math.min(...edges)) / SHORE;
        this.fade[i] = LOSS + 30 * edge ** 2;
      }
    }
  }

  step(dt: number, frequency: number): void {
    const { cell, speed, walls, fade } = this;
    // Más de 0,7 celdas por paso y la cuenta se dispara.
    const parts = Math.max(1, Math.ceil((dt * WAVE_SPEED) / (cell * 0.6)));
    const h = dt / parts;
    const reach = ((WAVE_SPEED * h) / cell) ** 2;
    for (let part = 0; part < parts; part++) {
      const { height: now, before, next } = this;
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLUMNS; x++) {
          const i = y * COLUMNS + x;
          if (walls[i]) continue;
          // Contra una pared el agua sube y baja, y la ola vuelve.
          const near = (dx: number, dy: number) => {
            const [a, b] = [x + dx, y + dy];
            if (a < 0 || b < 0 || a >= COLUMNS || b >= ROWS) return now[i]!;
            const j = b * COLUMNS + a;
            return walls[j] ? now[i]! : now[j]!;
          };
          const bend = near(1, 0) + near(-1, 0) + near(0, 1) + near(0, -1) - 4 * now[i]!;
          const damp = (fade[i]! * h) / 2;
          next[i] =
            (2 * now[i]! - (1 - damp) * before[i]! + reach * speed[i]! ** 2 * bend) / (1 + damp);
          // La orilla también devuelve el agua a su nivel: si no, se queda un escalón parado.
          next[i]! *= 1 - 0.1 * fade[i]! * h;
        }
      }
      if (frequency > 0) {
        this.phase += 2 * Math.PI * frequency * h;
        for (const i of this.sources) next[i] = Math.sin(this.phase);
      }
      [this.before, this.height, this.next] = [now, next, before];
    }
  }
}
