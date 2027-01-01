import type { RootState } from '@react-three/fiber';

/**
 * La tarjeta gráfica tarda hasta 2 s en preparar cada shader, y Three.js los pide de uno en uno al
 * dibujar: el arranque se quedaba 15 s parado. Aquí se piden todos a la vez, se espera sin bloquear
 * la página y solo entonces se dibuja.
 */

type Scene = Pick<RootState, 'gl' | 'scene' | 'camera'>;

/** ms entre una mirada y otra, y los que se espera como mucho. */
const LOOKS = 30;
const PATIENCE = 60_000;

const frame = { isHeld: true };
/** No se dibuja: se están preparando los shaders, y en pantalla sigue la última imagen. */
export const isHeld = () => frame.isHeld;

async function finish({ gl }: Scene): Promise<void> {
  const since = performance.now();
  while (performance.now() - since < PATIENCE) {
    if (
      gl.info.programs?.every((program) => (program as { isReady?(): boolean }).isReady?.() ?? true)
    )
      return;
    await new Promise((done) => setTimeout(done, LOOKS));
  }
}

/** Prepara lo que hace falta para dibujar la escena tal y como está; mientras, no se dibuja. */
export async function warmUp(scene: Scene): Promise<void> {
  frame.isHeld = true;
  scene.gl.compile(scene.scene, scene.camera);
  await finish(scene);
  frame.isHeld = false;
}
