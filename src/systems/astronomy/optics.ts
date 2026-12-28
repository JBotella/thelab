/** Óptica de un telescopio de tienda: de los datos de la caja, lo que se verá. */

export const TUBES = {
  achromat: {
    name: 'Refractor acromático',
    about: 'Dos lentes. Barato y resistente, pero con bordes violetas si es corto.',
    obstruction: 0,
    flip: [-1, 1],
  },
  apo: {
    name: 'Refractor apocromático',
    about: 'Lentes especiales que juntan todos los colores. El más nítido por mm, y el más caro.',
    obstruction: 0,
    flip: [-1, 1],
  },
  newton: {
    name: 'Reflector Newton',
    about: 'Un espejo. El que más abertura da por su precio. La imagen sale del revés.',
    obstruction: 0.25,
    flip: [-1, -1],
  },
  cassegrain: {
    name: 'Schmidt-Cassegrain',
    about: 'Espejo y lente: mucha focal en un tubo corto.',
    obstruction: 0.34,
    flip: [-1, 1],
  },
  maksutov: {
    name: 'Maksutov',
    about: 'Muy compacto y de focal muy larga: bueno para la Luna y los planetas.',
    obstruction: 0.3,
    flip: [-1, 1],
  },
} as const satisfies Record<
  string,
  {
    name: string;
    about: string;
    /** Parte del diámetro que tapa el espejo pequeño. */
    obstruction: number;
    /** Hacia dónde queda la imagen, con la pieza en codo que suelen traer: -1, del revés. */
    flip: readonly [number, number];
  }
>;
export type TubeKind = keyof typeof TUBES;

/** Lo que pone en la caja, en mm. */
export interface Rig {
  readonly tube: TubeKind;
  readonly aperture: number;
  readonly focal: number;
  readonly eyepiece: number;
  /** ° que abarca la vista dentro del ocular. */
  readonly apparent: number;
  /** Lente de Barlow: alarga la focal esas veces. 1: no se pone. */
  readonly barlow: number;
  /** Índices en AIRS y en SKIES. */
  readonly air: number;
  readonly sky: number;
}

/** Lo que ensancha el aire cada punto, en segundos de arco. */
export const AIRS = [
  { name: 'Quieto', blur: 0.8 },
  { name: 'Normal', blur: 2 },
  { name: 'Revuelto', blur: 4.5 },
] as const;
/** `naked`: magnitud más débil a simple vista. `glow`: claridad del fondo, de 0 a 1. `clear`: lo que
 * resalta sobre él lo extenso y débil. */
export const SKIES = [
  { name: 'Campo', naked: 6.3, glow: 0.003, clear: 0.8 },
  { name: 'Pueblo', naked: 5.3, glow: 0.015, clear: 0.45 },
  { name: 'Ciudad', naked: 4, glow: 0.05, clear: 0.18 },
] as const;

export const EYEPIECES = [40, 32, 25, 20, 15, 10, 6, 4] as const;
export const APPARENTS = [40, 52, 68, 82, 100] as const;
export const BARLOWS = [1, 2, 3] as const;
export const LIMITS = { aperture: [40, 500], focal: [200, 5000] } as const;

const NAKED = { eyepiece: 25, apparent: 52, barlow: 1, air: 1, sky: 0 } as const;
/** Modelos corrientes. */
export const MODELS: readonly { readonly name: string; readonly rig: Rig }[] = [
  { name: 'Refractor 70/700', rig: { ...NAKED, tube: 'achromat', aperture: 70, focal: 700 } },
  {
    name: 'Refractor corto 120/600',
    rig: { ...NAKED, tube: 'achromat', aperture: 120, focal: 600 },
  },
  { name: 'Apocromático 100/700', rig: { ...NAKED, tube: 'apo', aperture: 100, focal: 700 } },
  { name: 'Newton 130/650', rig: { ...NAKED, tube: 'newton', aperture: 130, focal: 650 } },
  { name: 'Dobson 200/1200', rig: { ...NAKED, tube: 'newton', aperture: 200, focal: 1200 } },
  { name: 'Dobson 400/1800', rig: { ...NAKED, tube: 'newton', aperture: 400, focal: 1800 } },
  { name: 'Maksutov 127/1500', rig: { ...NAKED, tube: 'maksutov', aperture: 127, focal: 1500 } },
  {
    name: 'Schmidt-Cassegrain 203/2032',
    rig: { ...NAKED, tube: 'cassegrain', aperture: 203, focal: 2032 },
  },
];

const RAD = Math.PI / 180;
/** mm de campo que caben en un portaocular de 2 pulgadas. */
const BARREL = 46;
/** mm de la pupila de noche: la luz que sale más ancha no entra en el ojo. */
export const EYE = 7;

export interface Optics {
  readonly power: number;
  /** Focal entre abertura. */
  readonly ratio: number;
  /** rad del centro al borde de lo que se abarca. */
  readonly field: number;
  /** mm del chorro de luz que sale por el ocular. */
  readonly pupil: number;
  /** Aumento a partir del que solo se amplía lo borroso. */
  readonly useful: number;
  /** Segundos de arco del detalle más fino que daría sin aire. */
  readonly finest: number;
  /** Segundos de arco que se ensancha cada punto, con el aire. */
  readonly blur: number;
  /** Magnitud de la estrella más débil que se ve. */
  readonly faintest: number;
  /** Veces la luz que entra en el ojo. */
  readonly light: number;
  /** Luz de lo extenso, de 0 a 1, comparada con la de a simple vista. */
  readonly surface: number;
  /** Bordes de color, de 0 a 1, y los segundos de arco que se ensanchan. */
  readonly fringe: number;
  readonly violet: number;
}

export function opticsOf(rig: Rig): Optics {
  const { aperture, focal, eyepiece, apparent, barlow } = rig;
  const { obstruction } = TUBES[rig.tube];
  const long = focal * barlow;
  const power = long / eyepiece;
  const ratio = focal / aperture;
  const pupil = aperture / power;
  const clear = 1 - obstruction ** 2;
  // Límite de Dawes.
  const finest = 116 / aperture;
  const used = Math.min(pupil, EYE) / pupil;
  // Conrady: con f/D menor que 5 veces la abertura en pulgadas ya se nota el violeta.
  const calm = ratio / (5 * (aperture / 25.4));
  const fringe = rig.tube === 'achromat' ? Math.min(Math.max(1 - calm, 0), 1) : 0;
  return {
    power,
    ratio,
    field: Math.min((apparent * RAD) / power, BARREL / long) / 2,
    pupil,
    useful: 2 * aperture,
    finest,
    blur: Math.hypot(finest, AIRS[rig.air]!.blur),
    faintest: SKIES[rig.sky]!.naked - 4 + 5 * Math.log10(aperture * used) + 2.5 * Math.log10(clear),
    light: (aperture / EYE) ** 2 * clear,
    surface: (Math.min(pupil, EYE) / EYE) ** 2 * clear,
    fringe,
    violet: rig.tube === 'achromat' ? 103 / ratio / 2 : 0,
  };
}

/** Lo que diría quien entiende antes de comprarlo. Vacío: todo encaja. */
export function adviceOf(rig: Rig): string[] {
  const { power, useful, pupil, ratio, fringe, blur, finest } = opticsOf(rig);
  const advice: string[] = [];
  if (power > useful)
    advice.push(
      `Demasiado aumento: con ${rig.aperture} mm, de ${useful}× en adelante solo se amplía lo borroso.`,
    );
  if (pupil > EYE)
    advice.push('Se pierde luz: el chorro que sale del ocular es más ancho que la pupila del ojo.');
  if (fringe > 0.45)
    advice.push('Lo brillante tendrá un borde violeta: es corto para ser acromático.');
  if (ratio < 3 || ratio > 20)
    advice.push('Con esa focal y esa abertura no se fabrica casi ninguno.');
  if (blur > finest * 3)
    advice.push('Hoy manda el aire: un telescopio más grande no daría más detalle.');
  return advice;
}
