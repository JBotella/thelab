import { useKeyNames } from '@/state/keys';
import { useReplay } from '@/state/replay';
import './replayPanel.css';

const seconds = (value: number) =>
  value.toLocaleString('es', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** La barra de la repetición: el momento que se ve, a qué velocidad, y sus teclas. */
export function ReplayPanel() {
  const shown = useReplay((state) => state.shown);
  const keyOf = useKeyNames();
  if (!shown) return null;
  const { left, length, speed, isPlaying, isFollowing } = shown;
  const pace =
    speed === 1
      ? 'velocidad real'
      : `${Math.round(1 / speed).toLocaleString('es')} veces más lento`;
  return (
    <section className="replay" aria-label="Repetición">
      <p>
        <strong>REPETICIÓN</strong> {isPlaying ? '▶' : '❚❚'} −{seconds(left)} s · {pace}
      </p>
      <div className="replay__bar">
        <span style={{ width: `${length > 0 ? 100 * (1 - left / length) : 0}%` }} />
      </div>
      <p className="replay__keys">
        <kbd>{keyOf('jump')}</kbd> {isPlaying ? 'Parar' : 'Seguir'} <kbd>←</kbd> <kbd>→</kbd> 1 s{' '}
        <kbd>Rueda</kbd> paso a paso <kbd>↑</kbd> <kbd>↓</kbd> velocidad{' '}
        <kbd>{keyOf('forward')}</kbd>
        <kbd>{keyOf('left')}</kbd>
        <kbd>{keyOf('back')}</kbd>
        <kbd>{keyOf('right')}</kbd> volar <kbd>{keyOf('sprint')}</kbd> deprisa{' '}
        <kbd>{keyOf('use')}</kbd> {isFollowing ? 'dejar de seguirlo' : 'seguir lo que miras'}{' '}
        <kbd>{keyOf('replay')}</kbd> Salir
      </p>
    </section>
  );
}
