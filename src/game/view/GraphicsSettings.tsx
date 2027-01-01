import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { PerspectiveCamera, type Material, type Mesh } from 'three';
import { useSettingsStore } from '@/state/settingsStore';
import { warmUp } from './warmUp';

/** Aplica el campo de visión y, en calidad baja, quita las sombras. */
export function GraphicsSettings() {
  const fov = useSettingsStore((state) => state.fov);
  const shadows = useSettingsStore((state) => state.quality !== 'low');
  // Se modifican al leerlos: la cámara y el renderizador no son estado de React.
  const get = useThree((state) => state.get);
  const camera = useThree((state) => state.camera);

  useEffect(() => {
    const { camera: lens } = get();
    if (!(lens instanceof PerspectiveCamera)) return;
    lens.fov = fov;
    lens.updateProjectionMatrix();
  }, [get, camera, fov]);

  useEffect(() => {
    const view = get();
    const { gl, scene } = view;
    if (gl.shadowMap.enabled === shadows) return;
    gl.shadowMap.enabled = shadows;
    gl.shadowMap.needsUpdate = true;
    // Los materiales se compilan sabiendo si hay sombras: hay que rehacerlos.
    scene.traverse((object) => {
      const { material } = object as Partial<Mesh>;
      const materials: Material[] = Array.isArray(material) ? material : material ? [material] : [];
      for (const each of materials) each.needsUpdate = true;
    });
    void warmUp(view);
  }, [get, shadows]);

  return null;
}
