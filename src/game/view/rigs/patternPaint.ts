import { DataTexture, LinearFilter, RGBAFormat, SRGBColorSpace } from 'three';
import { THROW, LASERS } from '@/game/level/lasers';
import { brightness, isRound, type Target } from '@/systems/optics/diffraction';

const WIDTH = 2048;
const HEIGHT = 128;
/** m de alto de la banda que se dibuja: los puntos son cuadrados. */
export const BAND = (LASERS.wide / WIDTH) * HEIGHT;
const PIXEL = LASERS.wide / WIDTH;
/** m de medio alto del haz: una lente lo estira de pie, y las franjas se ven de lejos. */
const TALL = 0.045;
/** El ojo ve las partes flojas mucho más de lo que son. */
const seen = (light: number) => Math.min(1, Math.sqrt(light) * 1.05);

/** El dibujo de la luz en la pantalla. Solo se vuelve a hacer si cambia algo. */
export class PatternPaint {
  private readonly pixels = new Uint8Array(WIDTH * HEIGHT * 4);
  readonly texture = new DataTexture(this.pixels, WIDTH, HEIGHT, RGBAFormat);
  private last = '';

  constructor() {
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.minFilter = this.texture.magFilter = LinearFilter;
  }

  draw(target: Target, wavelength: number, [r, g, b]: readonly [number, number, number]): void {
    const key = JSON.stringify([target, wavelength]);
    if (key === this.last) return;
    const wasRound = this.last.includes('interferometer') && key.includes('interferometer');
    this.last = key;
    const { pixels } = this;
    const put = (x: number, y: number, light: number) => {
      const at = (y * WIDTH + x) * 4;
      const shown = seen(light) * 255;
      pixels[at] = r * shown;
      pixels[at + 1] = g * shown;
      pixels[at + 2] = b * shown;
      pixels[at + 3] = 255;
    };
    const [midX, midY] = [(WIDTH - 1) / 2, (HEIGHT - 1) / 2];
    if (!wasRound) pixels.fill(0);
    if (isRound(target)) {
      // Lo mismo en todas las direcciones: basta con calcular un radio.
      const radial = Array.from({ length: HEIGHT }, (_, i) =>
        brightness(target, wavelength, (i / 2) * PIXEL, THROW),
      );
      for (let y = 0; y < HEIGHT; y++)
        for (let x = Math.ceil(midX - midY); x <= midX + midY; x++) {
          const at = Math.min(HEIGHT - 2, Math.hypot(x - midX, y - midY) * 2);
          const low = Math.floor(at);
          const light = radial[low]! + (radial[low + 1]! - radial[low]!) * (at - low);
          put(x, y, at >= HEIGHT - 3 ? 0 : light);
        }
    } else {
      const tall = Array.from({ length: HEIGHT }, (_, y) =>
        Math.exp(-2 * (((y - midY) * PIXEL) / TALL) ** 2),
      );
      for (let x = 0; x < WIDTH; x++) {
        const light = brightness(target, wavelength, (x - midX) * PIXEL, THROW);
        if (light < 1e-5) continue;
        for (let y = 0; y < HEIGHT; y++) if (tall[y]! > 1e-4) put(x, y, light * tall[y]!);
      }
    }
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
