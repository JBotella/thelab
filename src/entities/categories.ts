import type { PartCategory, PartDefinition } from './types';

export const categories: readonly { id: PartCategory; name: string }[] = [
  { id: 'construction', name: 'Construcción' },
  { id: 'mechanics', name: 'Mecánica' },
  { id: 'motors', name: 'Motores' },
  { id: 'electricity', name: 'Electricidad' },
  { id: 'electronics', name: 'Electrónica' },
  { id: 'automation', name: 'Automatización' },
  { id: 'fluids', name: 'Fluidos' },
  { id: 'chemistry', name: 'Química' },
];

/** Sin mayúsculas ni tildes, para que "tuberia" encuentre "Tubería". */
const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** Componentes cuyo nombre, categoría o palabras clave contienen todas las palabras buscadas. */
export function searchParts(parts: readonly PartDefinition[], query: string): PartDefinition[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return parts.filter((part) => {
    const category = categories.find(({ id }) => id === part.category)!.name;
    const text = normalize(`${part.name} ${part.keywords} ${category}`);
    return words.every((word) => text.includes(word));
  });
}
