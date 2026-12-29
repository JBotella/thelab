import { opticsOf, type Rig } from '@/systems/astronomy/optics';
import type { Lesson, LessonContext } from '../types';

const SATURN = 'Saturno';
const ANDROMEDA = 'Galaxia de Andrómeda';
/** Índices en AIRS y en SKIES. */
const QUIET = 0;
const [FIELD, , CITY] = [0, 1, 2];

const isSmall = ({ tube, aperture, focal }: Rig) =>
  tube === 'achromat' && aperture === 70 && focal === 700;
const isBig = ({ tube, aperture, focal }: Rig) =>
  tube === 'newton' && aperture === 200 && focal === 1200;

/** Se mira eso, por un telescopio que cumple. */
const sees =
  (target: string, fits: (rig: Rig) => boolean) =>
  ({ telescope }: LessonContext): boolean =>
    telescope?.target === target && fits(telescope.rig);
const powerOf = (rig: Rig) => opticsOf(rig).power;

export const telescopes: Lesson = {
  id: 'telescopios',
  category: 'astronomy',
  title: 'Qué telescopio comprar',
  summary: 'Por qué importa más la abertura que los aumentos.',
  telescope: true,
  setup: () => ({ entities: [], connections: [] }),
  steps: [
    {
      kind: 'task',
      text: 'Ve al telescopio, apunta a Saturno y elige en «Mi telescopio» el modelo «Refractor 70/700», con el aire quieto.',
      hint: 'El modelo está debajo de «Mi telescopio», y el aire, más abajo. Está en el patio, al lado del planetario, pero con el botón vas directo.',
      done: sees(SATURN, (rig) => isSmall(rig) && rig.air === QUIET),
      note: 'Es de los que más se regalan. 70 es la abertura: los mm de su lente. 700 es la focal, y los aumentos son la focal entre los mm del ocular.',
    },
    {
      kind: 'question',
      text: 'En la caja pone «¡525 aumentos!». ¿Cómo se verá Saturno con todos ellos?',
      options: ['Grande y con más detalle', 'Grande, pero borroso y oscuro', 'Igual que con pocos'],
      note: 'Apuntado. Pruébalo.',
    },
    {
      kind: 'task',
      text: 'Ponle el ocular de 4 mm y la Barlow de 3×.',
      hint: 'La lente de Barlow multiplica la focal: 700 × 3 entre 4 son 525 aumentos.',
      done: sees(SATURN, (rig) => isSmall(rig) && powerOf(rig) > 500),
      note: 'Grande, borroso y oscuro. Una lente de 70 mm no distingue más detalle por mucho que se amplíe, y la misma luz se reparte en más sitio.',
    },
    {
      kind: 'task',
      text: 'Busca el mayor aumento que aprovecha este telescopio, sin pasarte del máximo útil.',
      hint: 'El máximo útil está en la ficha: el doble de los mm de abertura. Prueba con oculares y Barlow hasta quedarte entre 100 y 140 aumentos.',
      done: sees(SATURN, (rig) => {
        const { power, useful } = opticsOf(rig);
        return isSmall(rig) && power >= 100 && power <= useful;
      }),
      note: 'Más pequeño, pero más nítido y más claro. De ahí en adelante solo se amplía lo borroso: los 525 de la caja no sirven para nada.',
    },
    {
      kind: 'question',
      text: 'Un Dobson 200/1200 tiene un espejo de 200 mm. ¿Cuánta más luz recoge que la lente de 70?',
      options: ['Casi 3 veces más', 'Unas 8 veces más', 'Unas 130 veces más'],
      answer: 1,
      note: 'Unas 8: lo que cuenta es la superficie, que va con el cuadrado. 200 entre 70 son 2,9, y 2,9 por 2,9, algo más de 8.',
    },
    {
      kind: 'task',
      text: 'Cambia al «Dobson 200/1200», con el aire quieto, y mira Saturno a unos 200 aumentos.',
      hint: '1200 entre 6 son 200: ocular de 6 mm, sin Barlow.',
      done: sees(
        SATURN,
        (rig) => isBig(rig) && rig.air === QUIET && powerOf(rig) >= 180 && powerOf(rig) <= 310,
      ),
      note: 'Más grande y más nítido a la vez. Con casi el triple de abertura distingue detalles casi tres veces más finos, si el aire lo deja.',
    },
    {
      kind: 'task',
      text: 'Apunta ahora a la galaxia de Andrómeda con el Dobson, mirando desde la ciudad.',
      hint: 'En «Apuntar a» está su botón. El sitio se cambia en «Se mira desde».',
      done: sees(ANDROMEDA, (rig) => isBig(rig) && rig.sky === CITY),
      note: 'Casi no se ve. Las farolas aclaran el cielo, y la galaxia, que es muy débil, se pierde en ese fondo. A Saturno, tan brillante, no le afecta.',
    },
    {
      kind: 'task',
      text: 'Sin cambiar de telescopio, llévatelo al campo y pon el ocular de 25 mm o uno más largo.',
      hint: '«Se mira desde: Campo». Con menos aumento cabe más galaxia, y se ve más clara.',
      done: sees(
        ANDROMEDA,
        (rig) => isBig(rig) && rig.sky === FIELD && rig.eyepiece >= 25 && rig.barlow === 1,
      ),
      note: 'El mismo telescopio, y otra galaxia. Para lo débil, un cielo oscuro vale tanto como un telescopio más grande.',
    },
    {
      kind: 'question',
      text: 'Vas a comprar uno. ¿En qué te fijas primero?',
      options: ['En los aumentos de la caja', 'En la abertura', 'En lo largo que es el tubo'],
      answer: 1,
      note: 'En la abertura: de ella salen la luz y el detalle. Los aumentos se cambian con el ocular. Y que puedas moverlo: el mejor es el que se usa.',
    },
  ],
  next: 'Compara el «Refractor corto 120/600» y el «Apocromático 100/700» mirando el borde de la Luna, y busca el violeta.',
};
