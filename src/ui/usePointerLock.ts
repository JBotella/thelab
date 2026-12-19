import { useEffect, type RefObject } from 'react';
import { useSessionStore } from '@/state/sessionStore';

const reportFailure = () => useSessionStore.setState({ pointerLockFailed: true });

/** Captura el ratón y refleja su estado en la sesión. Devuelve la función que la solicita. */
export function usePointerLock(target: RefObject<HTMLElement | null>): () => void {
  useEffect(() => {
    const onChange = () => {
      const playing = document.pointerLockElement !== null;
      useSessionStore.setState(playing ? { playing, pointerLockFailed: false } : { playing });
    };
    document.addEventListener('pointerlockchange', onChange);
    document.addEventListener('pointerlockerror', reportFailure);
    return () => {
      document.removeEventListener('pointerlockchange', onChange);
      document.removeEventListener('pointerlockerror', reportFailure);
    };
  }, []);

  return () => {
    // Los navegadores antiguos no devuelven promesa; el fallo llega por pointerlockerror.
    Promise.resolve(target.current?.requestPointerLock()).catch(reportFailure);
  };
}
