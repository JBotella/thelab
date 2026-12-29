import { DOUBLES } from '@/systems/astronomy/telescope';
import type { SkyBody } from './skySearch';

/** Índices en POWERS. */
const [WIDE, HALF, HIGH, MORE, MOST] = [0, 1, 2, 3, 4];

interface Note {
  /** En qué fijarse. */
  readonly text: string;
  /** Con qué ocular conviene empezar. */
  readonly power: number;
}

const NOTES: Record<string, Note> = {
  Luna: {
    power: WIDE,
    text: 'Busca la raya entre el día y la noche: allí el Sol da de lado y los cráteres se llenan de sombra. Con luna llena no hay sombras y se ve plana.',
  },
  Sol: {
    power: WIDE,
    text: 'Se ve con un filtro que quita casi toda la luz. Nunca mires al Sol de verdad por un telescopio sin él: quema el ojo en un instante.',
  },
  Mercurio: {
    power: MOST,
    text: 'Tiene fases como la Luna, porque gira por dentro de nuestra órbita. Siempre está cerca del Sol, y por eso cuesta verlo.',
  },
  Venus: {
    power: MOST,
    text: 'Sus nubes no dejan ver el suelo, pero sí sus fases. Cuanto más fino es el creciente, más cerca está y más grande se ve.',
  },
  Marte: {
    power: MOST,
    text: 'Se distinguen el casquete de hielo y las manchas oscuras, que son roca. Cada dos años se acerca y se ve hasta siete veces más grande.',
  },
  Júpiter: {
    power: HIGH,
    text: 'Los puntos en fila son las cuatro lunas que vio Galileo en 1610. Acelera el tiempo: Ío da una vuelta en menos de dos días, y su sombra cruza las nubes.',
  },
  Saturno: {
    power: MOST,
    text: 'La raya negra de los anillos es el hueco de Cassini. Se inclinan con los años: en 2025 estuvieron de canto. A 400× cabe Titán, su luna mayor, que tiene aire y lagos de metano.',
  },
  Urano: {
    power: MOST,
    text: 'Un disco verdoso sin detalles. Gira tumbado. Fue el primer planeta que se descubrió con un telescopio, en 1781.',
  },
  Neptuno: {
    power: MOST,
    text: 'Está tan lejos que su luz tarda cuatro horas en llegar. Se encontró en 1846 haciendo cuentas: algo tiraba de Urano.',
  },
  Plutón: {
    power: WIDE,
    text: 'Es más pequeño que la Luna y está tan lejos que solo se ve un punto débil. Clyde Tombaugh lo encontró en 1930 comparando fotos de noches distintas: lo que se había movido era él. Pruébalo con «Noche siguiente».',
  },
  Albireo: {
    power: HIGH,
    text: 'A simple vista es una estrella; por el ocular son dos, una dorada y otra azul. El color dice su temperatura: la azul es más caliente.',
  },
  Mizar: {
    power: HIGH,
    text: 'Está en el mango del Carro. Por el telescopio son dos, y fue la primera pareja que se descubrió así, en el siglo XVII.',
  },
  Pléyades: {
    power: WIDE,
    text: 'Estrellas jóvenes que nacieron juntas. A simple vista se cuentan seis o siete; son más de mil. La bruma azul es polvo que alumbran.',
  },
  'Galaxia de Andrómeda': {
    power: WIDE,
    text: 'Es tan grande que solo cabe el centro. Su luz salió hace dos millones y medio de años, y se acerca a la nuestra.',
  },
  'Nebulosa de Orión': {
    power: WIDE,
    text: 'Una nube de gas donde están naciendo estrellas. La foto está hecha en infrarrojo, que atraviesa el polvo y deja ver las del centro.',
  },
  'Nebulosa del Anillo': {
    power: MORE,
    text: 'El gas que soltó una estrella como el Sol al morir. Lo que queda de ella es el puntito del centro.',
  },
  'Nebulosa del Cangrejo': {
    power: HALF,
    text: 'Los restos de una estrella que estalló. En China la vieron en el año 1054: brilló tanto que se veía de día.',
  },
  'Galaxia del Remolino': {
    power: HALF,
    text: 'Fue la primera en la que se vieron brazos en espiral. La pequeña de al lado tira de ella.',
  },
  'Cúmulo de Hércules': {
    power: HALF,
    text: 'Cientos de miles de estrellas muy viejas, apretadas en una bola. En 1974 se le mandó un mensaje por radio: tardará 23.000 años.',
  },
};

const KINDS: Partial<Record<SkyBody['kind'], string>> = {
  Estrella:
    'Por mucho que se aumente sigue siendo un punto: está demasiado lejos. Los anillos que la rodean los hace la luz al pasar por la boca del tubo.',
  Galaxia: 'Cientos de miles de millones de estrellas, tan lejos que se ven como una nube.',
  Nebulosa: 'Una nube de gas y polvo entre las estrellas.',
  Cúmulo: 'Estrellas que nacieron juntas y siguen juntas.',
};

const PHOTO = 'Es una foto de larga exposición: con el ojo se vería gris y mucho más débil.';

export function noteOf({ name, kind, far }: SkyBody): string {
  const text = NOTES[name]?.text ?? (name in DOUBLES ? 'Por el telescopio son dos.' : KINDS[kind]!);
  return far && name !== 'Nebulosa de Orión' ? `${text} ${PHOTO}` : text;
}

export const bestPower = ({ name, kind, zoom = 1 }: SkyBody): number =>
  NOTES[name]?.power ??
  (name in DOUBLES ? MORE : kind === 'Estrella' ? HIGH : zoom >= 8 ? HALF : WIDE)!;

/** Lo que más merece la pena, además de los planetas. */
export const SHOWPIECES = [
  'Pléyades',
  'Nebulosa de Orión',
  'Galaxia de Andrómeda',
  'Albireo',
  'Nebulosa del Anillo',
  'Galaxia del Remolino',
  'Cúmulo de Hércules',
] as const;
