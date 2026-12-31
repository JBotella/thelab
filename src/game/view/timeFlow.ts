import type { Clock } from 'three';

/** A qué velocidad corre lo que se ve: 1, como la realidad; 0, parado. */
export const timeFlow = {
  pace: 1,
  /** s de la realidad entre las dos últimas imágenes. */
  real: 0,
};

/** Hace que el reloj de la escena obedezca a `timeFlow`. Devuelve cómo dejarlo como estaba. */
export function slowClock(clock: Clock): () => void {
  const tick = clock.getDelta;
  clock.getDelta = () => {
    const real = tick.call(clock);
    timeFlow.real = real;
    clock.elapsedTime -= real * (1 - timeFlow.pace);
    return real * timeFlow.pace;
  };
  return () => {
    clock.getDelta = tick;
    timeFlow.pace = 1;
  };
}
