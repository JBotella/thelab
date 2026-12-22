import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import type { SurfaceTexture } from '@/materials/catalog';

const SIZE = 512;

/** Cuántos metros cubre cada repetición de la textura. */
const TILE_METERS: Record<SurfaceTexture, number> = {
  concrete: 4,
  wood: 1.2,
  brushed: 1,
  grass: 9,
};

/** Ruido de valor determinista y repetible sin costuras: los periodos deben ser enteros. */
export function noise(
  u: number,
  v: number,
  periodU: number,
  periodV: number,
  seed: number,
): number {
  const hash = (ix: number, iy: number) => {
    let h = (ix % periodU) * 374761393 + (iy % periodV) * 668265263 + seed * 1274126177;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  const x = u * periodU;
  const y = v * periodV;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = (x - ix) ** 2 * (3 - 2 * (x - ix));
  const fy = (y - iy) ** 2 * (3 - 2 * (y - iy));
  const top = hash(ix, iy) * (1 - fx) + hash(ix + 1, iy) * fx;
  const bottom = hash(ix, iy + 1) * (1 - fx) + hash(ix + 1, iy + 1) * fx;
  return top * (1 - fy) + bottom * fy;
}

/** Luminancia [0, 1] que multiplica al color del material. */
const patterns: Record<SurfaceTexture, (u: number, v: number) => number> = {
  concrete: (u, v) => {
    const stains = noise(u, v, 5, 5, 1) * 0.25 + noise(u, v, 13, 13, 2) * 0.2;
    const grain = noise(u, v, 60, 60, 3) * 0.2 + noise(u, v, 250, 250, 4) * 0.35;
    return 0.8 + (stains + grain) * 0.2;
  },
  wood: (u, v) => {
    const warp = noise(u, v, 2, 5, 5) * 0.5;
    const rings = Math.sin((v * 9 + warp) * Math.PI * 2) * 0.5 + 0.5;
    return 0.7 + rings * 0.12 + noise(u, v, 6, 190, 6) * 0.18;
  },
  grass: (u, v) =>
    0.62 +
    noise(u, v, 6, 6, 8) * 0.14 +
    noise(u, v, 40, 40, 9) * 0.1 +
    noise(u, v, 250, 250, 10) * 0.14,
  brushed: (u, v) => 0.86 + noise(u, v, 3, 240, 7) * 0.14,
};

export function createSurfaceTexture(kind: SurfaceTexture): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(SIZE, SIZE);
  const pattern = patterns[kind];
  for (let i = 0; i < SIZE * SIZE; i++) {
    const value = pattern((i % SIZE) / SIZE, Math.floor(i / SIZE) / SIZE) * 255;
    image.data.set([value, value, value, 255], i * 4);
  }
  context.putImageData(image, 0, 0);

  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.setScalar(1 / TILE_METERS[kind]);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
