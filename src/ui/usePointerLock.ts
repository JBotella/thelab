import { useEffect } from 'react';
import { reportPointerLockFailure, useSessionStore } from '@/state/sessionStore';

/** Refleja en la sesión la captura del ratón, que el navegador puede soltar por su cuenta. */
export function usePointerLock(): void {
  useEffect(() => {
    const onChange = () => {
      if (document.pointerLockElement) {
        useSessionStore.setState({
          mode: 'explore',
          active: true,
          pointerLockFailed: false,
          studied: null,
          calculating: false,
          tuning: null,
        });
      } else {
        const { mode, calculating, tuning } = useSessionStore.getState();
        if (mode === 'explore' && !calculating && tuning === null)
          useSessionStore.setState({ active: false });
      }
    };
    document.addEventListener('pointerlockchange', onChange);
    document.addEventListener('pointerlockerror', reportPointerLockFailure);
    return () => {
      document.removeEventListener('pointerlockchange', onChange);
      document.removeEventListener('pointerlockerror', reportPointerLockFailure);
    };
  }, []);
}
