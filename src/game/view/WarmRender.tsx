import { useFrame, useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { useSessionStore } from '@/state/sessionStore';
import { isHeld, warmUp } from './warmUp';

/** Dibuja la escena, y no antes de tenerlo todo preparado. Va al final, con todo ya puesto. */
export function WarmRender() {
  const get = useThree((state) => state.get);
  useEffect(() => {
    let isGone = false;
    const scene = get();
    // Preguntar por los errores obliga a esperar a cada shader: solo al programar.
    scene.gl.debug.checkShaderErrors = import.meta.env.DEV;
    void warmUp(scene).then(() => {
      if (!isGone) useSessionStore.setState({ ready: true });
    });
    return () => {
      isGone = true;
    };
  }, [get]);
  // Con prioridad, deja de dibujar por su cuenta React Three Fiber.
  useFrame(({ gl, scene, camera }) => {
    if (!isHeld()) gl.render(scene, camera);
  }, 1);
  return null;
}
