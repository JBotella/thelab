import { SRGBColorSpace, TextureLoader, type Texture } from 'three';

const loaded = new Map<string, Texture>();

/** Mapa de la superficie de un astro. Se carga la primera vez y sirve para todos los que lo usan. */
export function planetMap(name: string): Texture {
  let texture = loaded.get(name);
  if (!texture) {
    texture = new TextureLoader().load(`./planetas/${name}.jpg`);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    loaded.set(name, texture);
  }
  return texture;
}
