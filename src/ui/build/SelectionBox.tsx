import { useEditorStore } from '@/state/editorStore';

/** Recuadro de selección: continuo si elige lo que contiene, discontinuo si elige lo que toca. */
export function SelectionBox() {
  const box = useEditorStore((state) => state.selectionBox);
  if (!box) return null;
  const { from, to } = box;
  return (
    <div
      className="selection-box"
      data-touching={to[0] < from[0]}
      style={{
        left: Math.min(from[0], to[0]),
        top: Math.min(from[1], to[1]),
        width: Math.abs(to[0] - from[0]),
        height: Math.abs(to[1] - from[1]),
      }}
    />
  );
}
