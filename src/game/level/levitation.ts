import type { Vec3 } from '@/core/math';
import { FIELDS, WALL } from './dimensions';
import { fieldsRoomSign } from './fields';
import { DECOR, type LevelBuilder } from './LevelBuilder';
import { rigConsole } from './rigConsole';

/** La pista de imanes de la sala noreste de «Campos y partículas»: dos rectas y dos medias vueltas. */
export const MAGLEV = {
  x: 12.65,
  z: -48.8,
  /** Altura de la cara de arriba de los imanes, y su grueso. */
  y: 1.25,
  thick: 0.05,
  /** m de cada recta, radio de las curvas y ancho de la pista. */
  straight: 2.6,
  radius: 1.25,
  wide: 0.2,
} as const;
const { x: X, z: Z, y: Y, thick: THICK, straight: STRAIGHT, radius: RADIUS, wide: WIDE } = MAGLEV;
/** m de una vuelta. */
export const LAP = 2 * STRAIGHT + 2 * Math.PI * RADIUS;

/** Un punto de la pista, a esos m de la salida: su sitio en el suelo, y hacia dónde va. */
export function trackAt(along: number): {
  readonly x: number;
  readonly z: number;
  readonly heading: number;
} {
  const s = ((along % LAP) + LAP) % LAP;
  const bend = Math.PI * RADIUS;
  const half = STRAIGHT / 2;
  // Por delante hacia +X, la curva del este, por detrás hacia −X y la del oeste.
  if (s < STRAIGHT) return { x: X - half + s, z: Z + RADIUS, heading: 0 };
  if (s < STRAIGHT + bend) {
    const angle = (s - STRAIGHT) / RADIUS;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    return { x: X + half + RADIUS * sin, z: Z + RADIUS * cos, heading: angle };
  }
  if (s < 2 * STRAIGHT + bend)
    return { x: X + half - (s - STRAIGHT - bend), z: Z - RADIUS, heading: Math.PI };
  const angle = (s - 2 * STRAIGHT - bend) / RADIUS;
  return {
    x: X - half - RADIUS * Math.sin(angle),
    z: Z - RADIUS * Math.cos(angle),
    heading: Math.PI + angle,
  };
}
/** En una curva: ahí hay que sujetarla de lado. */
export const isBend = (along: number): boolean => {
  const s = ((along % LAP) + LAP) % LAP;
  const bend = Math.PI * RADIUS;
  return (s > STRAIGHT && s < STRAIGHT + bend) || s > 2 * STRAIGHT + bend;
};

export const watchesMaglev = ([x, y, z]: Vec3): boolean =>
  y > 0 && y < FIELDS.low && x > FIELDS.hall[1] + WALL && x < FIELDS.x[1] && z < FIELDS.split;

export function buildMaglev(b: LevelBuilder): void {
  fieldsRoomSign(b, 'LEVITACIÓN', 'east', 'north');
  const tiles = 84;
  const long = LAP / tiles;
  for (let i = 0; i < tiles; i++) {
    const { x, z, heading } = trackAt((i + 0.5) * long);
    const rotation: Vec3 = [0, heading, 0];
    b.box('steel', [x, Y - THICK + 0.005, z], [long + 0.02, 0.01, WIDE], { rotation });
    // Tres filas: los polos de los lados, al revés que el del centro. A lo largo no cambian.
    for (const row of [-1, 0, 1]) {
      const aside = (row * WIDE) / 3;
      const at: Vec3 = [
        x + Math.sin(heading) * aside,
        Y - THICK / 2 + 0.005,
        z + Math.cos(heading) * aside,
      ];
      b.box(
        row === 0 ? 'lab-red' : 'aluminium',
        at,
        [long * 0.94, THICK - 0.01, WIDE / 3 - 0.006],
        {
          rotation,
        },
      );
    }
  }
  // Los pies, por fuera: por debajo de la pista también se pasa.
  for (let i = 0; i < 8; i++) {
    const { x, z, heading } = trackAt((i + 0.5) * (LAP / 8));
    const [ox, oz] = [Math.sin(heading), Math.cos(heading)];
    const out = WIDE / 2 + 0.16;
    b.box('lab-graphite', [x + ox * out, (Y - THICK) / 2, z + oz * out], [0.06, Y - THICK, 0.06]);
    b.box(
      'lab-graphite',
      [x + ox * (out / 2 + 0.05), Y - THICK - 0.012, z + oz * (out / 2 + 0.05)],
      [0.05, 0.024, out + 0.06],
      { rotation: [0, heading, 0] },
    );
  }
  // La botella de nitrógeno líquido.
  b.cylinder('aluminium', [X, 0.4, Z], 0.28, 0.8);
  b.cylinder('aluminium', [X, 0.86, Z], 0.14, 0.12);
  b.cylinder('lab-petrol', [X, 0.95, Z], 0.16, 0.06, DECOR);
  rigConsole(b, 'maglev', [X, 0, Z + RADIUS + 1.55], 'south', [
    ['ENFRIAR', 'cool', 'Echarle nitrógeno líquido encima de la pista'],
    ['EMPUJAR', 'push', 'Darle un empujón'],
    ['SEPARAR', 'gap', 'Cambiar a qué altura se enfría'],
    ['PESO', 'load', 'Ponerle peso encima'],
    ['VOLCAR', 'flip', 'Ponerla boca abajo, colgada de la pista'],
  ]);
  b.sign({
    text: 'LEVITACIÓN MAGNÉTICA',
    subtitle: 'Un superconductor clavado en el aire',
    position: [X, 2.9, FIELDS.z[0] + 0.05],
    rotation: [0, 0, 0],
    width: 4.4,
    height: 0.85,
  });
}
