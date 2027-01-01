import { CanvasTexture, LinearFilter, SRGBColorSpace } from 'three';
import type { CloudChamber } from '@/game/runtime/CloudChamber';
import { CHAMBER_CM, SHIELDS, SOURCES, type Track } from '@/systems/quantum/radiation';

const WIDE = 1024;
const SCALE = WIDE / CHAMBER_CM.wide;
const DEEP = CHAMBER_CM.deep * SCALE;
/** s en los que un rastro se queda en un tercio. */
const FADES = 1.5;
/** s entre borrados: con pasos más cortos, el redondeo del lienzo dejaría siempre un resto. */
const FADE_EVERY = 0.15;
/** px/s que cae y se desplaza la niebla. */
const DRIFT = 5;
const MAGNET_COLOR = '#4f8cff';

/** Las gotas de un rastro, cada una un poco fuera de su línea. */
function paint(pen: CanvasRenderingContext2D, { points, drops, wide }: Track): void {
  pen.fillStyle = '#eef6ff';
  for (let i = 1; i < points.length; i++) {
    const [[a, b], [c, d]] = [points[i - 1]!, points[i]!];
    const many = Math.hypot(c - a, d - b) * drops;
    for (let k = Math.random(); k < many; k++) {
      const share = k / many;
      const loose = () => (Math.random() + Math.random() - 1) * wide;
      const size = 0.7 + Math.random() * 1.2;
      pen.globalAlpha = 0.55 + 0.45 * Math.random();
      pen.beginPath();
      pen.arc(
        (a + (c - a) * share + loose()) * SCALE,
        (b + (d - b) * share + loose()) * SCALE,
        size,
        0,
        Math.PI * 2,
      );
      pen.fill();
    }
  }
  pen.globalAlpha = 1;
}

/** Lo que se ve en la cámara de niebla: un lienzo con los rastros, y otro con ellos y lo demás. */
export class CloudPicture {
  private readonly mist = document.createElement('canvas');
  private readonly whole = document.createElement('canvas');
  /** s que faltan por borrar. */
  private due = 0;
  readonly texture = new CanvasTexture(this.whole);

  constructor() {
    for (const canvas of [this.mist, this.whole])
      Object.assign(canvas, { width: WIDE, height: DEEP });
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.generateMipmaps = false;
    this.texture.minFilter = LinearFilter;
  }

  /** Han pasado `passed` s desde la última vez. */
  draw(cloud: CloudChamber, passed: number): void {
    const { mist } = this;
    const [pen, front] = [mist.getContext('2d')!, this.whole.getContext('2d')!];
    const { source, shield, hasMagnet } = cloud;
    // La niebla cae y se borra poco a poco, y encima van los rastros nuevos.
    this.due += passed;
    if (this.due > FADE_EVERY) {
      pen.globalCompositeOperation = 'copy';
      pen.globalAlpha = Math.exp(-this.due / FADES);
      pen.drawImage(mist, DRIFT * 0.4 * this.due, DRIFT * this.due);
      pen.globalCompositeOperation = 'source-over';
      pen.globalAlpha = 1;
      this.due = 0;
    }
    for (const track of cloud.takeTracks()) paint(pen, track);

    front.fillStyle = '#05080b';
    front.fillRect(0, 0, WIDE, DEEP);
    front.drawImage(mist, 0, 0);
    const [sx, sy] = CHAMBER_CM.source;
    if (SOURCES[source]!.ray) {
      front.fillStyle = '#e76624';
      front.fillRect(0, sy * SCALE - 9, sx * SCALE - 4, 18);
      front.fillStyle = '#ffd27a';
      front.fillRect(sx * SCALE - 8, sy * SCALE - 6, 6, 12);
    }
    if (shield > 0) {
      front.fillStyle = SHIELDS[shield]!.color;
      const thick = [0, 2, 9, 26][shield]!;
      front.fillRect(CHAMBER_CM.shield * SCALE, sy * SCALE - 130, thick, 260);
    }
    // Una regla de 5 cm.
    front.fillStyle = front.strokeStyle = '#9fb3bd';
    front.fillRect(WIDE - 30 - 5 * SCALE, DEEP - 26, 5 * SCALE, 3);
    front.font = '20px sans-serif';
    front.textAlign = 'center';
    front.fillText('5 cm', WIDE - 30 - 2.5 * SCALE, DEEP - 34);
    if (hasMagnet) {
      front.fillStyle = MAGNET_COLOR;
      front.fillText('Imán: 30 mT', WIDE - 90, 30);
    }
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
