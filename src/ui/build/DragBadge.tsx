import { useEffect, useRef } from 'react';
import { useEditorStore } from '@/state/editorStore';
import { usePlaceable } from '@/state/placeables';
import { Icon } from './icons';

/** Icono del componente que se arrastra, junto al cursor. */
export function DragBadge() {
  const dragged = usePlaceable(useEditorStore((state) => (state.dragging ? state.placing : null)));
  const dragging = dragged !== null;
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!dragging) return;
    const follow = ({ clientX, clientY }: PointerEvent) => {
      if (!ref.current) return;
      ref.current.style.transform = `translate(${clientX + 14}px, ${clientY + 14}px)`;
      ref.current.hidden = false;
    };
    window.addEventListener('pointermove', follow);
    return () => window.removeEventListener('pointermove', follow);
  }, [dragging]);

  if (!dragged) return null;
  return (
    <div className="drag-badge" ref={ref} hidden>
      <Icon name={dragged.icon} />
    </div>
  );
}
