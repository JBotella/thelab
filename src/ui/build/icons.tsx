import type { ReactNode } from 'react';

const paths = {
  select: <path d="M5 3l14 8-6 1.8L10 19z" />,
  move: <path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />,
  rotate: <path d="M20 12a8 8 0 1 1-2.6-5.9M20 3v5h-5" />,
  scale: <path d="M4 20h7v-7H4zM11 4h9v9M20 4l-8 8" />,
  play: <path d="M7 4l13 8-13 8z" />,
  pause: <path d="M8 5v14M16 5v14" />,
  stop: <path d="M6 6h12v12H6z" />,
  reset: <path d="M4 12a8 8 0 1 0 2.600-5.900M4 3v5h5" />,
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
  'primitive.plate': <path d="M2 13l10-5 10 5-10 5zM2 13v2l10 5 10-5v-2" />,
  'primitive.ramp': <path d="M3 18L17 6v9M3 18l12 2 6-5M17 6l4 2v7M15 20l6-12" />,
  'primitive.bar': <path d="M4 18L18 4M6 20L20 6M4 18l2 2M18 4l2 2" />,
  'primitive.tube': (
    <path d="M5 6a7 3 0 1 0 14 0 7 3 0 1 0-14 0M9 6a3 1.2 0 1 0 6 0 3 1.2 0 1 0-6 0M5 6v12a7 3 0 0 0 14 0V6" />
  ),
  'structure.beam': <path d="M5 4h14v4h-5v8h5v4H5v-4h5V8H5z" />,
  'structure.bracket': <path d="M5 3h4v12h12v4H5zM9 15l7-7" />,
  'structure.frame': <path d="M3 3h18v18H3zM7 7h10v10H7z" />,
  construction: <path d="M3 21V9l9-6 9 6v12zM9 21v-7h6v7" />,
  mechanics: (
    <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" />
  ),
  motors: <path d="M4 8h12v9H4zM16 11h5v3h-5M7 8V5h6v3M4 20h12" />,
  electricity: <path d="M13 2L5 14h6l-1 8 9-13h-6z" />,
  electronics: (
    <path d="M7 7h10v10H7zM10 7V3M14 7V3M10 21v-4M14 21v-4M7 10H3M7 14H3M21 10h-4M21 14h-4" />
  ),
  fluids: <path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z" />,
  chemistry: <path d="M9 3h6M10 3v6L4 19c-.6 1.200 0 2 1 2h14c1 0 1.600-.8 1-2L14 9V3M7 15h10" />,
} satisfies Record<string, ReactNode>;

/** Los componentes sin icono propio usan el del cubo. */
export function Icon({ name }: { name: string }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      {paths[name as keyof typeof paths] ?? paths['primitive.box']}
    </svg>
  );
}
