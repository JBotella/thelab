import type { ReactNode } from 'react';

const paths = {
  select: <path d="M5 3l14 8-6 1.8L10 19z" />,
  move: <path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />,
  rotate: <path d="M20 12a8 8 0 1 1-2.6-5.9M20 3v5h-5" />,
  scale: <path d="M4 20h7v-7H4zM11 4h9v9M20 4l-8 8" />,
  undo: <path d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3" />,
  redo: <path d="M16 5l4 4-4 4M20 9H10a5 5 0 0 0 0 10h3" />,
  snap: <path d="M4 4h16v16H4zM4 9.3h16M4 14.6h16M9.3 4v16M14.6 4v16" />,
  duplicate: <path d="M8 8h12v12H8zM16 8V4H4v12h4" />,
  delete: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  'primitive.box': <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9" />,
  'primitive.sphere': <path d="M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0c0 2 4 3.5 9 3.5s9-1.5 9-3.5" />,
  'primitive.cylinder': (
    <path d="M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6" />
  ),
  'primitive.cone': (
    <path d="M12 3L4 18c0 1.7 3.6 3 8 3s8-1.3 8-3zM4 18c0-1.7 3.6-3 8-3s8 1.3 8 3" />
  ),
} satisfies Record<string, ReactNode>;

/** Los componentes sin icono propio usan el del cubo. */
export function Icon({ name }: { name: string }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      {paths[name as keyof typeof paths] ?? paths['primitive.box']}
    </svg>
  );
}
