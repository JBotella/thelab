import { useRigs } from '@/state/rigs';

/** Lo que se le apaga la vista a quien aguanta muchas g: primero el color, y luego los lados. */
export function SightVeil() {
  const veil = useRigs((state) => state.veil);
  if (!veil) return null;
  const { grey, tunnel } = veil;
  const open = 75 * (1 - tunnel);
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        backdropFilter: `grayscale(${grey})`,
        background: `radial-gradient(circle, transparent ${Math.max(0, open - 22)}%, rgb(0 0 0 / ${Math.min(1, tunnel * 2)}) ${open}%)`,
      }}
    />
  );
}
