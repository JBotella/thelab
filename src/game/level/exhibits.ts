import type { Vec3 } from '@/core/math';
import { OBSERVATORY } from './dimensions';
import { DECOR, type LevelBuilder } from './LevelBuilder';
import { rigConsole } from './rigConsole';

const [NORTH] = OBSERVATORY.z;
/** m: los pupitres van detrás, contra la pared, para no tapar lo que se mira. */
const REACH = 5.5;
/** El pozo de gravedad: centro, altura del borde, m de radio y m por cada UA. */
export const WELL = { x: -34.9, y: 0.95, z: 5.5, radius: 1.1, unit: 0.62 } as const;
/** La maqueta del Sol, la Tierra y la Luna. `screen`: la Luna vista desde la Tierra. */
export const TELLURION = { x: -30.6, y: 1.25, z: 5.3, earth: 0.72, moon: 0.19 } as const;
export const MOON_SCREEN = { x: TELLURION.x, y: 2.75, z: NORTH + 0.07, radius: 0.62 } as const;
/** La plaza en la que cambia tu peso, al aire libre y detrás del planetario. */
export const PLAZA = { x: -44.5, z: 17.5, radius: 2.2 } as const;

const inside = ([, y, z]: Vec3) =>
  y > 0 && y < OBSERVATORY.height && z > NORTH && z < OBSERVATORY.z[1];
export const watchesWell = (eye: Vec3): boolean => inside(eye) && eye[0] > -37 && eye[0] < -32.5;
export const watchesTellurion = (eye: Vec3): boolean =>
  inside(eye) && eye[0] >= -32.5 && eye[0] < OBSERVATORY.x[1];
export const isOnPlaza = ([x, , z]: Vec3): boolean =>
  Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.radius;
export const watchesPlaza = ([x, y, z]: Vec3): boolean =>
  y > 0 && Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.radius + 2.6;

export function buildExhibits(b: LevelBuilder): void {
  // El pozo: el hueco lo dibuja la vista.
  b.cylinder('lab-petrol', [WELL.x, 0.06, WELL.z], 0.62, 0.12);
  b.cylinder('lab-graphite', [WELL.x, 0.2, WELL.z], 0.12, 0.2);
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const away = WELL.radius - 0.03;
    b.box(
      'lab-graphite',
      [WELL.x + Math.cos(angle) * away, WELL.y / 2 - 0.03, WELL.z + Math.sin(angle) * away],
      [0.06, WELL.y - 0.06, 0.06],
      { rotation: [0, -angle, 0] },
    );
  }
  rigConsole(
    b,
    'well',
    [WELL.x, 0, NORTH + 0.3],
    'south',
    [
      ['LANZAR', 'launch', 'Lanzar un planeta de lado'],
      ['MÁS', 'faster', 'Lanzarlo más deprisa'],
      ['MENOS', 'slower', 'Lanzarlo más despacio'],
      ['ESTRELLA', 'star', 'Cambiar lo que pesa la estrella'],
    ],
    REACH,
  );
  b.sign({
    text: 'POZO DE GRAVEDAD',
    subtitle: 'Caer sin llegar nunca: eso es una órbita',
    position: [WELL.x, 2.6, NORTH + 0.05],
    rotation: [0, 0, 0],
    width: 3,
    height: 0.62,
  });

  b.cylinder('lab-petrol', [TELLURION.x, 0.05, TELLURION.z], 0.45, 0.1);
  b.cylinder('lab-graphite', [TELLURION.x, 0.6, TELLURION.z], 0.05, 1);
  rigConsole(
    b,
    'tellurion',
    [TELLURION.x, 0, NORTH + 0.3],
    'south',
    [
      ['ECLIPSE', 'next', 'Ir al siguiente eclipse'],
      ['PARAR', 'pace', 'Parar, seguir o acelerar los días'],
      ['INCLINAR', 'tilt', 'Poner o quitar la inclinación de la Luna'],
    ],
    REACH,
  );
  b.box('lab-graphite', [MOON_SCREEN.x, MOON_SCREEN.y, NORTH + 0.03], [1.5, 1.5, 0.05], DECOR);
  b.sign({
    text: 'LA LUNA, DESDE AQUÍ',
    position: [MOON_SCREEN.x, MOON_SCREEN.y + 0.95, NORTH + 0.05],
    rotation: [0, 0, 0],
    width: 1.9,
    height: 0.28,
  });

  // La plaza: un disco enrasado, sin bordillo con el que tropezar.
  const { x, z, radius } = PLAZA;
  b.box('lab-asphalt', [x + 0.3, -0.25, z + 2.4], [6.2, 0.5, 10.8]);
  b.cylinder('lab-petrol', [x, 0.006, z], radius, 0.012, DECOR);
  b.cylinder('lab-safety', [x, 0.004, z], radius + 0.1, 0.01, DECOR);
  rigConsole(b, 'plaza', [x, 0, z - radius - 0.5], 'south', [
    ['MUNDO', 'next', 'Ir a otro mundo'],
    ['ATRÁS', 'back', 'Volver al anterior'],
    ['TIERRA', 'home', 'Volver a la Tierra'],
  ]);
  b.sign({
    text: 'PESAR EN OTROS MUNDOS',
    subtitle: 'Ponte en el círculo y salta',
    position: [x, 2.4, z - radius - 0.7],
    rotation: [0, 0, 0],
    width: 3.6,
    height: 0.8,
  });
  for (const side of [-1.6, 1.6])
    b.box('lab-graphite', [x + side, 1.2, z - radius - 0.78], [0.1, 2.4, 0.1]);
}
