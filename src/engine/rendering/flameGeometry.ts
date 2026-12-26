import { Color, Float32BufferAttribute, LatheGeometry, Vector2 } from 'three';

/** Contorno de una llama de 1 de alto: ancha abajo y en punta arriba. */
const OUTLINE = [
  [0.02, -0.5],
  [0.55, -0.4],
  [0.9, -0.22],
  [1, -0.05],
  [0.8, 0.12],
  [0.45, 0.28],
  [0.18, 0.4],
  [0.02, 0.5],
] as const;

/** Llama que se deshace hacia la punta. Para materiales aditivos: lo negro no se ve. */
export function createFlame(base: string, tip: string): LatheGeometry {
  const geometry = new LatheGeometry(
    OUTLINE.map(([x, y]) => new Vector2(x, y)),
    12,
  );
  const { position } = geometry.attributes;
  const [from, to, color] = [new Color(base), new Color(tip), new Color()];
  const colors = Array.from({ length: position!.count }, (_, i) => {
    const height = position!.getY(i) + 0.5;
    color.lerpColors(from, to, height).multiplyScalar((1 - height) ** 1.3);
    return color.toArray();
  });
  geometry.setAttribute('color', new Float32BufferAttribute(colors.flat(), 3));
  return geometry;
}
