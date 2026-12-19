import { FrontSide, MeshStandardMaterial, type Texture } from 'three';
import { getMaterial, type SurfaceTexture } from '@/materials/catalog';
import { createSurfaceTexture } from './surfaceTextures';

/** Una instancia por material, compartida por todos los objetos que lo usan. */
export class MaterialLibrary {
  private readonly materials = new Map<string, MeshStandardMaterial>();
  private readonly textures = new Map<SurfaceTexture, Texture>();

  get(id: string): MeshStandardMaterial {
    let material = this.materials.get(id);
    if (!material) {
      const { color, roughness, metalness, texture, emissiveIntensity, opacity } =
        getMaterial(id).visual;
      material = new MeshStandardMaterial({
        color,
        roughness,
        metalness,
        // Con las caras traseras (por defecto) se cuela luz donde un objeto toca el suelo.
        shadowSide: FrontSide,
        map: texture ? this.getTexture(texture) : null,
      });
      if (opacity !== undefined) {
        material.transparent = true;
        material.opacity = opacity;
        material.depthWrite = false;
      }
      if (emissiveIntensity) {
        material.emissive.set(color);
        material.emissiveIntensity = emissiveIntensity;
      }
      this.materials.set(id, material);
    }
    return material;
  }

  private getTexture(kind: SurfaceTexture): Texture {
    let texture = this.textures.get(kind);
    if (!texture) {
      texture = createSurfaceTexture(kind);
      this.textures.set(kind, texture);
    }
    return texture;
  }

  /** Libera la memoria de GPU. Three.js vuelve a subir los recursos si se reutilizan. */
  dispose(): void {
    for (const material of this.materials.values()) material.dispose();
    for (const texture of this.textures.values()) texture.dispose();
  }
}
