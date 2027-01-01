import { DataTexture, LinearFilter, RGBAFormat, SRGBColorSpace } from 'three';
import { SHOCK_TUBE } from '@/game/level/shockTube';
import { ROOM_PRESSURE, type ShockTube } from '@/systems/fluids/shockTube';

/** Parte del tubo que se ve: de la membrana a la boca. */
const SEEN_FROM = (SHOCK_TUBE.membrane - SHOCK_TUBE.from) / (SHOCK_TUBE.mouth - SHOCK_TUBE.from);

/** El aire del tubo: de azul a rojo según lo que aprieta, y un trazo claro donde cambia de golpe. */
export class PressurePaint {
  private readonly pixels: Uint8Array<ArrayBuffer>;
  readonly texture: DataTexture;

  constructor(private readonly width: number) {
    this.pixels = new Uint8Array(width * 4);
    this.texture = new DataTexture(this.pixels, width, 1, RGBAFormat);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.minFilter = this.texture.magFilter = LinearFilter;
  }

  draw(tube: ShockTube): void {
    const { width, pixels } = this;
    const at = (x: number) => {
      const share = SEEN_FROM + (1 - SEEN_FROM) * (x / (width - 1));
      return tube.over(Math.min(tube.cells - 1, Math.floor(share * tube.cells)));
    };
    for (let x = 0; x < width; x++) {
      const over = at(x);
      // Logarítmico: se ven igual de bien una onda floja y una muy fuerte.
      const level = Math.min(1, Math.log10(1 + (Math.abs(over) / ROOM_PRESSURE) * 60) / 2.9);
      const jump = Math.abs(at(Math.min(width - 1, x + 2)) - at(Math.max(0, x - 2)));
      const edge = Math.min(1, (jump / (Math.abs(over) + 0.03 * ROOM_PRESSURE)) * 0.9);
      const [r, g, b] = over < 0 ? [70, 90, 220] : [255, 215 - 190 * level, 90 - 70 * level];
      const light = (value: number) => value + (255 - value) * edge;
      pixels.set(
        [light(r!), light(g!), light(b!), 255 * Math.min(0.9, level * 1.1 + edge * 0.6)],
        x * 4,
      );
    }
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
