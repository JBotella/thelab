import { useSessionStore } from '@/state/sessionStore';

/** Dónde está la palanca de un avión que se pilota con el ratón. */
export function StickPanel() {
  const stick = useSessionStore((state) => state.stick);
  if (!stick) return null;
  const { x, y } = stick;
  return (
    <svg className="stick" viewBox="-1.15 -1.15 2.3 2.3" aria-hidden="true">
      <rect x="-1.1" y="-1.1" width="2.2" height="2.2" rx="0.2" />
      <path d="M-1 0H1M0 -1V1" />
      <circle cx={x} cy={y} r="0.13" />
    </svg>
  );
}
