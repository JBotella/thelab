import type { Vec3 } from '@/core/math';
import { ANNEX } from './dimensions';
import { DECOR, type LevelBuilder } from './LevelBuilder';
import { rigConsole } from './rigConsole';

/** Centrifugadora de «Grandes ensayos», en la esquina noroeste. */
export const CENTRIFUGE = {
  x: -42.5,
  z: -41.8,
  /** Altura del gozne del que cuelga la cabina, y m hasta él desde el eje. */
  y: 2.1,
  arm: 2.35,
  /** m del gozne al suelo de la cabina, y a los ojos de quien va sentado. */
  drop: 1.45,
  eyes: 0.5,
  /** m de la valla que la rodea. */
  fence: 4.05,
} as const;
const { x: X, z: Z, y: Y, fence: FENCE } = CENTRIFUGE;
/** Donde se sale al bajar. */
export const CENTRIFUGE_EXIT: Vec3 = [X + FENCE + 1.4, 0.05, Z + 1.9];

export const watchesCentrifuge = ([x, y, z]: Vec3): boolean =>
  y < ANNEX.height && x > ANNEX.x[0] && x < -33 && z <= -39.2 && z > ANNEX.z[0];

export function buildCentrifuge(b: LevelBuilder): void {
  b.cylinder('concrete', [X, 0.1, Z], 1.1, 0.2);
  b.cylinder('lab-petrol', [X, 0.75, Z], 0.55, 1.1);
  b.cylinder('steel', [X, 1.55, Z], 0.22, 0.5);
  // Valla redonda: a este lado no se pasa mientras gira.
  const sides = 28;
  const wide = 2 * FENCE * Math.tan(Math.PI / sides);
  for (let i = 0; i < sides; i++) {
    const angle = (i / sides) * Math.PI * 2;
    const [px, pz] = [X + Math.cos(angle) * FENCE, Z + Math.sin(angle) * FENCE];
    const turn: Vec3 = [0, -angle, 0];
    b.box('lab-graphite', [px, 0.3, pz], [0.05, 0.6, wide], { rotation: turn });
    b.box('lab-safety', [px, 1.02, pz], [0.06, 0.06, wide], { rotation: turn });
    const corner = angle + Math.PI / sides;
    const out = FENCE / Math.cos(Math.PI / sides);
    b.cylinder(
      'lab-graphite',
      [X + Math.cos(corner) * out, 0.52, Z + Math.sin(corner) * out],
      0.035,
      1.04,
    );
  }
  // Hasta donde llega la cabina cuando sube.
  for (let i = 0; i < 40; i += 2) {
    const angle = (i / 40) * Math.PI * 2;
    b.box(
      'lab-safety',
      [X + Math.cos(angle) * 3.8, 0.004, Z + Math.sin(angle) * 3.8],
      [0.08, 0.008, 0.4],
      { rotation: [0, -angle, 0], ...DECOR },
    );
  }
  rigConsole(b, 'centrifuge', [X + FENCE + 0.55, 0, Z], 'east', [
    ['GIRAR', 'start', 'Ponerla en marcha, o frenar'],
    ['MÁS g', 'more', 'Subir las g a las que llega'],
    ['MENOS g', 'less', 'Bajar las g a las que llega'],
    ['DENTRO', 'load', 'Cambiar lo que va en la cabina'],
    ['SUBIRME', 'ride', 'Subir tú a la cabina'],
  ]);
  b.sign({
    text: 'CENTRIFUGADORA',
    subtitle: 'Hasta 100 veces tu peso',
    position: [X, Y + 2.6, ANNEX.z[0] + 0.05],
    rotation: [0, 0, 0],
    width: 4,
    height: 0.9,
  });
}
