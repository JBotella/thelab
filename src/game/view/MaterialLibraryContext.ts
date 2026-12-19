import { createContext, useContext } from 'react';
import type { MaterialLibrary } from '@/engine/rendering/MaterialLibrary';

export const MaterialLibraryContext = createContext<MaterialLibrary | null>(null);

export function useMaterialLibrary(): MaterialLibrary {
  const library = useContext(MaterialLibraryContext);
  if (!library) throw new Error('Falta MaterialLibraryContext');
  return library;
}
