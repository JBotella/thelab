/** Aspecto de quien juega: un cuerpo, cuatro piezas que se combinan y sus colores. */
export type BodyKind = 'hombre' | 'mujer';
export const SLOTS = ['head', 'top', 'legs', 'feet'] as const;
export type Slot = (typeof SLOTS)[number];
export type Tint = 'skin' | 'hair' | Exclude<Slot, 'head'>;

export interface Look {
  readonly body: BodyKind;
  readonly pieces: Readonly<Record<Slot, string>>;
  /** Los que se han cambiado; los demás, como vienen. */
  readonly colors: Readonly<Partial<Record<Tint, string>>>;
  readonly glasses: boolean;
}

/** La bata se hace con la chaqueta del traje y un faldón. */
export const COAT = 'Lab';
export const COAT_BASE = 'Suit';

/** Piezas de cada cuerpo, por el nombre de su conjunto en el modelo. */
export const PIECES: Readonly<
  Record<BodyKind, Readonly<Record<Slot, Readonly<Record<string, string>>>>>
> = {
  hombre: {
    head: {
      Suit: 'Pelo corto',
      CasualHoodie: 'Rizado',
      Casual2: 'Coleta',
      Beach: 'De punta',
      Shaved: 'Rapado',
      Bald: 'Calvo',
      Adventurer: 'Con barba',
      ShavedBeard: 'Rapado con barba',
      BaldBeard: 'Calvo con barba',
      Punk: 'Cresta',
      Farmer: 'Con sombrero',
      Worker: 'Con casco de obra',
      Spacesuit: 'Casco espacial',
    },
    top: {
      [COAT]: 'Bata de laboratorio',
      Suit: 'Chaqueta y corbata',
      Casual2: 'Camiseta',
      CasualHoodie: 'Sudadera',
      Beach: 'Camiseta de tirantes',
      Adventurer: 'Camisa de campo',
      Punk: 'Chaleco',
      Farmer: 'Peto y guantes',
      Worker: 'Chaleco reflectante',
      Spacesuit: 'Traje espacial',
    },
    legs: {
      Casual2: 'Vaqueros',
      Punk: 'Vaqueros rotos',
      Suit: 'De vestir',
      Adventurer: 'De campo',
      Worker: 'De trabajo',
      Farmer: 'Anchos',
      CasualHoodie: 'Cortos',
      Beach: 'Bañador',
      Spacesuit: 'Traje espacial',
    },
    feet: {
      Casual2: 'Zapatillas',
      CasualHoodie: 'Zapatillas altas',
      Suit: 'Zapatos',
      Adventurer: 'Botas',
      Farmer: 'Botas de campo',
      Beach: 'Chanclas',
      Spacesuit: 'Botas espaciales',
    },
  },
  mujer: {
    head: {
      Casual: 'Media melena',
      Formal: 'Recogido',
      SciFi: 'Corto con mechas',
      Adventurer: 'Muy corto',
      Shaved: 'Rapada',
      Bald: 'Calva',
      Punk: 'Cresta',
      Worker: 'Con casco de obra',
    },
    top: {
      [COAT]: 'Bata de laboratorio',
      Suit: 'Chaqueta',
      Casual: 'Camiseta',
      Formal: 'Blusa sin mangas',
      Adventurer: 'Camisa de campo',
      Punk: 'Chaqueta corta',
      Worker: 'Chaleco reflectante',
      SciFi: 'Traje técnico',
    },
    legs: {
      Casual: 'Ajustados',
      Suit: 'De vestir',
      Formal: 'Falda',
      Worker: 'De trabajo',
      Adventurer: 'Cortos',
      Punk: 'Rotos',
      SciFi: 'Traje técnico',
    },
    feet: {
      Casual: 'Zapatos',
      Formal: 'Bailarinas',
      Adventurer: 'Botas de campo',
      Punk: 'Botas altas',
      SciFi: 'Botas técnicas',
    },
  },
};

export const DEFAULT_LOOK: Look = {
  body: 'hombre',
  pieces: { head: 'Suit', top: COAT, legs: 'Casual2', feet: 'Casual2' },
  colors: {},
  glasses: false,
};

export const PALETTES: Readonly<Record<'skin' | 'hair' | 'cloth', readonly string[]>> = {
  skin: ['#f3d3b8', '#e5b994', '#d29b73', '#b97f56', '#96603d', '#74472c', '#52301f'],
  hair: ['#17120f', '#3a2418', '#6b4226', '#a4632f', '#d2a45c', '#e8d5a6', '#9b9b99', '#e9e9e6'],
  cloth: [
    '#eef1f0',
    '#8d979b',
    '#2b3236',
    '#1f3a5f',
    '#0e7376',
    '#3d6b3f',
    '#8a6a3b',
    '#d9a520',
    '#d2622a',
    '#a3262c',
    '#6d3f7d',
  ],
};

const HEX = /^#[0-9a-f]{6}$/i;
const TINTS: readonly Tint[] = ['skin', 'hair', 'top', 'legs', 'feet'];

/** Con otro cuerpo sigue lo que ese cuerpo también tiene; lo demás, lo primero de su lista. */
export function lookOf(saved: Partial<Look> | undefined): Look {
  const body = saved?.body === 'mujer' ? 'mujer' : 'hombre';
  const pieceOf = (slot: Slot) => {
    const options = PIECES[body][slot];
    const wanted = saved?.pieces?.[slot];
    return wanted !== undefined && Object.hasOwn(options, wanted)
      ? wanted
      : Object.keys(options)[0]!;
  };
  const colors = TINTS.flatMap((tint) => {
    const color = saved?.colors?.[tint];
    return color && HEX.test(color) ? [[tint, color] as const] : [];
  });
  return {
    body,
    pieces: {
      head: pieceOf('head'),
      top: pieceOf('top'),
      legs: pieceOf('legs'),
      feet: pieceOf('feet'),
    },
    colors: Object.fromEntries(colors),
    glasses: saved?.glasses === true,
  };
}

/** Otra pieza viene con sus colores: el elegido era para la de antes. */
export function wear(look: Look, slot: Slot, piece: string): Look {
  const colors = Object.entries(look.colors).filter(([tint]) => tint !== slot);
  return {
    ...look,
    pieces: { ...look.pieces, [slot]: piece },
    colors: Object.fromEntries(colors),
  };
}
