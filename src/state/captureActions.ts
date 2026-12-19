import { captureName, saveCapture } from '@/persistence/captures';
import { useSessionStore } from './sessionStore';
import { useWorldStore } from './worldStore';

let desktop = false;

export function startCaptures(isDesktop: boolean): void {
  desktop = isDesktop;
}

/** La hace el visor en el siguiente fotograma: es quien tiene la escena. */
export function requestCapture(): void {
  if (useSessionStore.getState().active) useSessionStore.setState({ capturing: true });
}

export async function keepCapture(image: Blob | null): Promise<void> {
  try {
    if (!image) throw new Error('El navegador no ha dado la imagen');
    const { name } = useWorldStore.getState().world;
    const place = await saveCapture(desktop, captureName(name, new Date()), image);
    useSessionStore.setState({ notice: `Captura guardada en ${place}` });
  } catch (error) {
    console.error(error);
    useSessionStore.setState({ notice: 'No se ha podido guardar la captura.' });
  }
}
