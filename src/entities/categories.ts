import type { PartCategory, PartDefinition } from './types';

export const categories: readonly { id: PartCategory; name: string }[] = [
  { id: 'construction', name: 'Construcción' },
  { id: 'mechanics', name: 'Mecánica' },
  { id: 'motors', name: 'Motores' },
  { id: 'electricity', name: 'Electricidad' },
  { id: 'electronics', name: 'Electrónica' },
  { id: 'automation', name: 'Automatización' },
  { id: 'optics', name: 'Óptica' },
  { id: 'fluids', name: 'Fluidos' },
  { id: 'chemistry', name: 'Química' },
  { id: 'astronomy', name: 'Astronomía' },
  { id: 'measure', name: 'Medida' },
  { id: 'magnetism', name: 'Magnetismo' },
  { id: 'gases', name: 'Gases y vacío' },
  { id: 'waves', name: 'Ondas y sonido' },
  { id: 'separation', name: 'Pilas, cristales y mezclas' },
  { id: 'ground', name: 'Materiales y Tierra' },
  { id: 'biology', name: 'Biología' },
  { id: 'quantum', name: 'Física moderna' },
  { id: 'ballistics', name: 'Balística y fuego' },
];

/** Sin mayúsculas ni tildes, para que "tuberia" encuentre "Tubería". */
const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** El texto contiene todas las palabras buscadas. */
export function matches(text: string, query: string): boolean {
  const normal = normalize(text);
  return normalize(query)
    .split(/\s+/)
    .every((word) => normal.includes(word));
}

/** Componentes que coinciden por su nombre, su categoría o sus palabras clave. */
export function searchParts(parts: readonly PartDefinition[], query: string): PartDefinition[] {
  return parts.filter((part) => {
    const category = categories.find(({ id }) => id === part.category)!.name;
    return matches(`${part.name} ${part.keywords} ${category}`, query);
  });
}
