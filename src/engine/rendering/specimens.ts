import type { SampleId } from '@/entities/biology/data';

/** Un número entre 0 y 1, siempre el mismo para la misma casilla. */
function chance(i: number, j: number, k = 0): number {
  const wave = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
  return wave - Math.floor(wave);
}

interface Slide {
  readonly context: CanvasRenderingContext2D;
  /** µm a cada lado del centro. */
  readonly half: number;
  /** px por µm. */
  readonly scale: number;
  readonly time: number;
}

/** Recorre las casillas de `size` µm que se ven. */
function* cells(
  { half }: Slide,
  width: number,
  tall = width,
): Generator<readonly [number, number]> {
  const [columns, rows] = [Math.ceil(half / width) + 1, Math.ceil(half / tall) + 1];
  for (let j = -rows; j <= rows; j++) for (let i = -columns; i <= columns; i++) yield [i, j];
}

function ellipse(slide: Slide, x: number, y: number, rx: number, ry: number, turn = 0): void {
  const { context, scale } = slide;
  context.beginPath();
  context.ellipse(
    x * scale,
    y * scale,
    Math.max(rx * scale, 0.4),
    Math.max(ry * scale, 0.4),
    turn,
    0,
    7,
  );
}

/** Células como ladrillos, con su pared y su núcleo teñido. */
function onion(slide: Slide): void {
  const { context, scale } = slide;
  const [long, wide] = [260, 75];
  const corner = (i: number, j: number) =>
    [
      (i + (j % 2 ? 0.5 : 0) + (chance(i, j) - 0.5) * 0.3) * long,
      (j + (chance(i, j, 1) - 0.5) * 0.18) * wide,
    ] as const;
  for (const [i, j] of cells(slide, long, wide)) {
    const [a, b] = [corner(i, j), corner(i + 1, j)];
    const [c, d] = [corner(i + 1, j + 1), corner(i, j + 1)];
    context.beginPath();
    for (const [n, [x, y]] of [a, b, c, d].entries()) {
      if (n === 0) context.moveTo(x * scale, y * scale);
      else context.lineTo(x * scale, y * scale);
    }
    context.closePath();
    context.fillStyle = `hsl(${38 + chance(i, j, 2) * 10} 55% ${82 + chance(i, j, 3) * 6}%)`;
    context.fill();
    context.strokeStyle = '#8a5a2b';
    context.lineWidth = Math.max(0.8, 2.6 * scale);
    context.stroke();
    // El núcleo, pegado a la pared.
    const x = a[0] + long * (0.25 + chance(i, j, 4) * 0.5);
    const y = a[1] + wide * (chance(i, j, 5) > 0.5 ? 0.74 : 0.28);
    ellipse(slide, x, y, 9, 7);
    context.fillStyle = '#a4562a';
    context.fill();
    ellipse(slide, x + 2, y - 1, 2, 2);
    context.fillStyle = '#6d3010';
    context.fill();
  }
}

/** Glóbulos rojos, de 7,5 µm y más claros en el centro, y alguno blanco. */
function blood(slide: Slide): void {
  const { context, half } = slide;
  // De lejos son demasiados para dibujarlos uno a uno, y ni se distinguen.
  if (half > 1200) {
    context.fillStyle = '#e9a7a0';
    context.fillRect(-1e4, -1e4, 2e4, 2e4);
  }
  const step = half > 1200 ? 34 : 10;
  for (const [i, j] of cells(slide, step)) {
    if (chance(i, j) < 0.3) continue;
    const x = (i + (chance(i, j, 1) - 0.5) * 0.8) * step;
    const y = (j + (chance(i, j, 2) - 0.5) * 0.8) * step;
    const isWhite = half < 1200 && chance(i, j, 3) > 0.994;
    if (isWhite) {
      ellipse(slide, x, y, 6.5, 6.5);
      context.fillStyle = '#d9d3ea';
      context.fill();
      for (const k of [0, 1, 2]) {
        ellipse(slide, x + Math.cos(k * 2.1) * 2.6, y + Math.sin(k * 2.1) * 2.4, 2.4, 1.9, k);
        context.fillStyle = '#5b3f94';
        context.fill();
      }
      continue;
    }
    const squash = 0.82 + chance(i, j, 4) * 0.18;
    ellipse(slide, x, y, 3.75, 3.75 * squash, chance(i, j, 5) * 3);
    context.fillStyle = '#d9635d';
    context.fill();
    ellipse(slide, x, y, 1.5, 1.4 * squash, 0);
    context.fillStyle = '#eda39b';
    context.fill();
  }
}

/** Un paramecio: una zapatilla con pelos que nada girando. */
function paramecium(slide: Slide, x: number, y: number, turn: number): void {
  const { context, scale, time } = slide;
  context.save();
  context.translate(x * scale, y * scale);
  context.rotate(turn);
  const at = { ...slide };
  context.strokeStyle = 'rgba(60, 90, 80, 0.55)';
  context.lineWidth = Math.max(0.5, 0.7 * scale);
  context.beginPath();
  for (let k = 0; k < 60; k++) {
    const angle = (k / 60) * Math.PI * 2;
    const [cx, cy] = [Math.cos(angle) * 100, Math.sin(angle) * 26];
    const sway = Math.sin(time * 22 + k * 0.8) * 0.35;
    context.moveTo(cx * scale, cy * scale);
    context.lineTo(
      (cx + Math.cos(angle + sway) * 9) * scale,
      (cy + Math.sin(angle + sway) * 9) * scale,
    );
  }
  context.stroke();
  ellipse(at, 0, 0, 100, 26);
  context.fillStyle = 'rgba(176, 205, 178, 0.92)';
  context.fill();
  context.strokeStyle = '#5b7a68';
  context.lineWidth = Math.max(0.8, 1.6 * scale);
  context.stroke();
  ellipse(at, 8, 2, 24, 10, 0.3);
  context.fillStyle = 'rgba(96, 120, 134, 0.8)';
  context.fill();
  // Las dos bolsas con las que saca el agua que le entra: se llenan y se vacían por turnos.
  for (const side of [-1, 1]) {
    const full = 3 + 5 * Math.abs(Math.sin(time * 0.7 + (side > 0 ? 1.57 : 0)));
    ellipse(at, side * 62, -3, full, full);
    context.fillStyle = 'rgba(238, 248, 246, 0.95)';
    context.fill();
  }
  for (let k = 0; k < 7; k++) {
    ellipse(at, -70 + k * 20, 10 * Math.sin(k * 2.2), 4, 4);
    context.fillStyle = 'rgba(120, 104, 52, 0.75)';
    context.fill();
  }
  context.restore();
}

/** Agua de charca: paramecios que nadan, algas en fila y bolitas verdes. */
function pond(slide: Slide): void {
  const { context, scale, half, time } = slide;
  for (const row of [-1, 0, 1]) {
    const y = row * 620 + 210;
    if (Math.abs(y) > half + 200) continue;
    for (let i = -Math.ceil(half / 80) - 1; i <= half / 80 + 1; i++) {
      context.save();
      context.translate(i * 80 * scale, (y + Math.sin(i * 0.5 + row) * 26) * scale);
      context.rotate(Math.cos(i * 0.5 + row) * 0.16);
      context.fillStyle = 'rgba(190, 220, 150, 0.8)';
      context.strokeStyle = '#5f7f35';
      context.lineWidth = Math.max(0.6, 1.8 * scale);
      context.fillRect(-40 * scale, -17 * scale, 80 * scale, 34 * scale);
      context.strokeRect(-40 * scale, -17 * scale, 80 * scale, 34 * scale);
      // Su cloroplasto es una cinta enrollada.
      context.strokeStyle = '#3f8f2c';
      context.lineWidth = Math.max(0.8, 5 * scale);
      context.beginPath();
      for (let k = 0; k <= 16; k++)
        context.lineTo((-38 + k * 4.75) * scale, Math.sin(k * 1.2) * 11 * scale);
      context.stroke();
      context.restore();
    }
  }
  for (const [i, j] of cells(slide, 150)) {
    if (chance(i, j) < 0.55) continue;
    const drift = Math.sin(time * 0.4 + i * 3 + j) * 6;
    ellipse(slide, (i + chance(i, j, 1)) * 150 + drift, (j + chance(i, j, 2)) * 150, 8, 8);
    context.fillStyle = 'rgba(82, 158, 62, 0.85)';
    context.fill();
  }
  const count = half > 500 ? 9 : 3;
  for (let k = 0; k < count; k++) {
    // Nadan en curvas grandes, a unas décimas de mm por segundo.
    const [rx, ry] = [half * (0.35 + 0.5 * chance(k, 1)), half * (0.3 + 0.5 * chance(k, 2))];
    const pace = ((k % 2 ? 1 : -1) * (120 + 110 * chance(k, 3))) / Math.max(rx, ry);
    const angle = time * pace + k * 2.4;
    const [vx, vy] = [-Math.sin(angle) * rx * pace, Math.cos(angle) * ry * pace];
    paramecium(slide, Math.cos(angle) * rx, Math.sin(angle) * ry, Math.atan2(vy, vx));
  }
}

/** Células de puzle, y entre ellas los estomas: las bocas por las que respira la hoja. */
function leaf(slide: Slide): void {
  const { context, scale, time } = slide;
  context.fillStyle = '#b9d79a';
  context.fillRect(-1e4, -1e4, 2e4, 2e4);
  const size = 62;
  context.strokeStyle = '#6f9a50';
  context.lineWidth = Math.max(0.6, 1.8 * scale);
  for (const [i, j] of cells(slide, size)) {
    const [x, y] = [(i + (j % 2 ? 0.5 : 0)) * size, j * size * 0.9];
    context.beginPath();
    for (let k = 0; k <= 40; k++) {
      const angle = (k / 40) * Math.PI * 2;
      const r = size * (0.5 + 0.07 * Math.sin(angle * 7 + chance(i, j) * 6));
      context.lineTo((x + Math.cos(angle) * r) * scale, (y + Math.sin(angle) * r) * scale);
    }
    context.fillStyle = `hsl(${92 + chance(i, j, 1) * 14} 45% ${72 + chance(i, j, 2) * 7}%)`;
    context.fill();
    context.stroke();
  }
  for (const [i, j] of cells(slide, size)) {
    if (chance(i, j, 6) < 0.45) continue;
    const [x, y] = [(i + 0.5 + (j % 2 ? 0.5 : 0)) * size, (j + 0.45) * size * 0.9];
    const turn = chance(i, j, 7) * 3.1;
    const open = 1.6 + 1.6 * (0.5 + 0.5 * Math.sin(time * 0.25 + chance(i, j, 8) * 6));
    ellipse(slide, x, y, 15, 10, turn);
    context.fillStyle = '#4f9a3c';
    context.fill();
    context.strokeStyle = '#2f6a24';
    context.stroke();
    ellipse(slide, x, y, 8.5, open, turn);
    context.fillStyle = '#16301a';
    context.fill();
  }
}

/** Bacterias del yogur: bastones de 3 µm y bolitas en cadena, teñidos de violeta. */
function bacteria(slide: Slide): void {
  const { context, scale, half, time } = slide;
  if (half > 400) {
    // Con pocos aumentos solo se ve polvo.
    context.fillStyle = 'rgba(112, 82, 160, 0.4)';
    for (const [i, j] of cells(slide, half / 26))
      if (chance(i, j) > 0.5)
        context.fillRect(
          (i + chance(i, j, 1)) * (half / 26) * scale,
          (j + chance(i, j, 2)) * (half / 26) * scale,
          1.4,
          1.4,
        );
    return;
  }
  for (const [i, j] of cells(slide, 7)) {
    if (chance(i, j) < 0.55) continue;
    // Tiemblan: el agua las empuja (movimiento browniano).
    const shake = (k: number) => 0.25 * Math.sin(time * (5 + k * 3) + i * 7 + j * 3 + k);
    const x = (i + chance(i, j, 1)) * 7 + shake(0);
    const y = (j + chance(i, j, 2)) * 7 + shake(1);
    const turn = chance(i, j, 3) * 3.14;
    if (chance(i, j, 4) > 0.45) {
      context.strokeStyle = '#6a46a8';
      context.lineCap = 'round';
      context.lineWidth = Math.max(0.8, 0.8 * scale);
      context.beginPath();
      context.moveTo((x - Math.cos(turn) * 1.3) * scale, (y - Math.sin(turn) * 1.3) * scale);
      context.lineTo((x + Math.cos(turn) * 1.3) * scale, (y + Math.sin(turn) * 1.3) * scale);
      context.stroke();
    } else {
      context.fillStyle = '#8a4fa3';
      for (let k = 0; k < 4; k++) {
        ellipse(slide, x + Math.cos(turn) * k * 0.95, y + Math.sin(turn) * k * 0.95, 0.5, 0.5);
        context.fill();
      }
    }
  }
}

const DRAW: Readonly<Record<SampleId, (slide: Slide) => void>> = {
  onion,
  blood,
  pond,
  leaf,
  bacteria,
};

/** Largos redondos para la regla. */
const RULES = [2, 5, 10, 20, 50, 100, 200, 500, 1000];

/** Lo que se ve por el ocular: `field` µm de lado a lado, con una regla abajo. */
export function drawSpecimen(
  canvas: HTMLCanvasElement,
  sample: SampleId,
  field: number,
  time: number,
): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  const size = canvas.width;
  const scale = size / field;
  context.save();
  context.fillStyle = '#f3f0e6';
  context.fillRect(0, 0, size, size);
  context.translate(size / 2, size / 2);
  DRAW[sample]({ context, half: field / 2, scale, time });
  context.restore();
  // Hacia el borde se oscurece, como en uno de verdad.
  const edge = context.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.36,
    size / 2,
    size / 2,
    size / 2,
  );
  edge.addColorStop(0, 'rgba(0, 0, 0, 0)');
  edge.addColorStop(1, 'rgba(10, 12, 14, 0.6)');
  context.fillStyle = edge;
  context.fillRect(0, 0, size, size);
  const rule = RULES.filter((length) => length < field * 0.3).at(-1) ?? 2;
  const [long, y] = [rule * scale, size * 0.84];
  context.fillStyle = 'rgba(16, 20, 22, 0.78)';
  context.fillRect(size / 2 - long / 2 - 12, y - 34, long + 24, 50);
  context.fillStyle = '#ffffff';
  context.fillRect(size / 2 - long / 2, y + 4, long, 5);
  context.font = `700 ${Math.round(size * 0.045)}px sans-serif`;
  context.textAlign = 'center';
  context.fillText(rule >= 1000 ? `${rule / 1000} mm` : `${rule} µm`, size / 2, y - 6);
}
