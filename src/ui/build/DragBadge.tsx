import { useEffect, useRef } from 'react';
import { useEditorStore } from '@/state/editorStore';
import { Icon } from './icons';

/** Icono del componente que se arrastra, junto al cursor. */
export function DragBadge() {
  const type = useEditorStore((state) => (state.dragging ? state.placing : null));
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!type) return;
    const follow = ({ clientX, clientY }: PointerEvent) => {
      if (!ref.current) return;
      ref.current.style.transform = `translate(${clientX + 14}px, ${clientY + 14}px)`;
      ref.current.hidden = false;
    };
    window.addEventListener('pointermove', follow);
    return () => window.removeEventListener('pointermove', follow);
  }, [type]);

  if (!type) return null;
  return (
    <div className="drag-badge" ref={ref} hidden>
      <Icon name={type} />
    </div>
  );
}
