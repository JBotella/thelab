import { useFrame } from '@react-three/fiber';
import { keepCapture } from '@/state/captureActions';
import { useSessionStore } from '@/state/sessionStore';

/** Píxeles de la foto por píxel de la ventana: la resolución en juego puede ser menor. */
const PHOTO_DPR = 2;

/** Hace la foto que se haya pedido: solo la escena, sin la interfaz. */
export function CaptureProbe() {
  useFrame(({ gl, scene, camera }) => {
    if (!useSessionStore.getState().capturing) return;
    useSessionStore.setState({ capturing: false });
    const dpr = gl.getPixelRatio();
    gl.setPixelRatio(Math.max(dpr, PHOTO_DPR));
    gl.render(scene, camera);
    // Copia la imagen en el acto; solo tarda en comprimirla.
    gl.domElement.toBlob((image) => void keepCapture(image), 'image/png');
    gl.setPixelRatio(dpr);
  });
  return null;
}
