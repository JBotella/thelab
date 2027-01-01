import type { Vec3 } from '@/core/math';
import { buildConsole, type ConsoleButton } from './console';
import { FIELDS } from './dimensions';
import { ALONG_X, ALONG_Z, DECOR, type LevelBuilder } from './LevelBuilder';
import type { TeslaCommand } from './types';

/** Alta tensión, al fondo de la sala central de «Campos y partículas». El centro del anillo de arriba. */
export const COIL = { x: 0.5, y: 4.35, z: -47.4, radius: 0.72 } as const;
/** Jaula de Faraday: se entra por el este, de espaldas a la bobina. */
export const CAGE = { x: 4, z: -44.6, half: 0.85, height: 2.4 } as const;
/** La varilla unida a tierra: a cuántos m del anillo se pone su punta. */
export const ROD = {
  y: 3.4,
  gaps: [1.2, 2.2, 3.2] as readonly number[],
  least: 0.3,
  most: 4.2,
} as const;
/** Tubos fluorescentes sin enchufar, cada uno más lejos. */
export const TUBES: readonly Vec3[] = [2.4, 3.6, 4.8, 6].map((away) => [
  COIL.x + away,
  1.35,
  COIL.z - 4.2,
]);

export const isInCage = ([x, y, z]: Vec3): boolean =>
  Math.abs(x - CAGE.x) < CAGE.half && Math.abs(z - CAGE.z) < CAGE.half && y < CAGE.height;
export const watchesTesla = ([x, y, z]: Vec3): boolean =>
  y < FIELDS.height && x > FIELDS.hall[0] && x < FIELDS.hall[1] && z > FIELDS.z[0] && z < -40;
/** Donde está la punta de la varilla, a esa distancia. */
export const rodTip = (gap: number): Vec3 => [COIL.x, ROD.y, COIL.z - COIL.radius - gap];

const command =
  (name: TeslaCommand, action: string): ConsoleButton['station'] =>
  (bounds) => ({ kind: 'tesla', command: name, action, bounds });
const BUTTONS: readonly ConsoleButton[] = [
  { text: 'BOBINA', material: 'lab-red', station: command('power', 'Encender o apagar la bobina') },
  { text: '−2 kW', station: command('less', 'Menos potencia') },
  { text: '+2 kW', station: command('more', 'Más potencia') },
  { text: 'VARILLA', station: command('rod', 'Acercar o alejar la varilla de tierra') },
  { text: 'AJUSTES', station: command('settings', 'Ajustarla a tu gusto') },
];

function buildCage(b: LevelBuilder): void {
  const { x, z, half, height } = CAGE;
  b.box('steel', [x, 0.012, z], [half * 2, 0.02, half * 2]);
  for (const side of [-1, 1])
    for (const way of [-1, 1])
      b.box('lab-safety', [x + side * half, height / 2, z + way * half], [0.07, height, 0.07]);
  // Barrotes y travesaños; por el este queda la puerta.
  const gap = (half * 2) / 9;
  for (let i = 1; i < 9; i++) {
    const at = i * gap - half;
    b.cylinder('steel', [x - half, height / 2, z + at], 0.012, height - 0.06);
    for (const way of [-1, 1])
      b.cylinder('steel', [x + at, height / 2, z + way * half], 0.012, height - 0.06);
    b.cylinder('steel', [x + at, height - 0.012, z], 0.012, half * 2 - 0.06, {
      ...ALONG_Z,
      ...DECOR,
    });
    b.cylinder('steel', [x, height + 0.012, z + at], 0.012, half * 2 - 0.06, {
      ...ALONG_X,
      ...DECOR,
    });
  }
  for (let i = 1; i < 12; i++) {
    const y = (i * height) / 12;
    b.cylinder('steel', [x - half - 0.02, y, z], 0.01, half * 2 - 0.06, { ...ALONG_Z, ...DECOR });
    for (const way of [-1, 1])
      b.cylinder('steel', [x, y, z + way * (half + 0.02)], 0.01, half * 2 - 0.06, {
        ...ALONG_X,
        ...DECOR,
      });
  }
  b.sign({
    text: 'JAULA DE FARADAY',
    subtitle: 'Aquí dentro no llega',
    position: [x + half + 0.09, height + 0.28, z],
    rotation: [0, Math.PI / 2, 0],
    width: 1.7,
    height: 0.44,
  });
}

export function buildTesla(b: LevelBuilder): void {
  const { x, z } = COIL;
  // La base, con el primario de tubo de cobre.
  b.cylinder('lab-petrol', [x, 0.35, z], 1.15, 0.7);
  b.cylinder('plastic-white', [x, 0.73, z], 1.1, 0.06);
  for (let i = 0; i < 5; i++)
    b.cylinder('copper', [x, 0.82 + i * 0.07, z], 0.98 - i * 0.09, 0.035, DECOR);
  // El secundario: miles de vueltas de hilo fino.
  b.cylinder('copper', [x, 2.5, z], 0.3, 2.9);
  for (const y of [1.06, 3.94]) b.cylinder('plastic-white', [x, y, z], 0.34, 0.06);
  // Los condensadores y el transformador, al lado.
  b.box('lab-graphite', [x - 2.3, 0.55, z + 0.6], [1.1, 1.1, 1.6]);
  b.box('lab-safety', [x - 2.3, 1.15, z + 0.6], [0.9, 0.08, 1.4], DECOR);
  b.cylinder('copper', [x - 1.45, 0.5, z + 0.3], 0.03, 0.66, ALONG_X);
  buildCage(b);
  // Soporte de los tubos.
  const [first, last] = [TUBES[0]!, TUBES.at(-1)!];
  b.box(
    'lab-graphite',
    [(first[0] + last[0]) / 2, 0.35, first[2]],
    [last[0] - first[0] + 0.5, 0.1, 0.24],
  );
  for (const end of [first[0], last[0]])
    b.box('lab-graphite', [end, 0.15, first[2]], [0.12, 0.3, 0.2]);
  for (const [at, y, deep] of TUBES) {
    b.cylinder('lab-graphite', [at, 0.46, deep], 0.05, 0.12);
    b.cylinder('lab-graphite', [at, y + 0.66, deep], 0.04, 0.06, DECOR);
  }
  // Hasta donde llega una chispa a tope.
  const away = 4.3;
  for (let i = 0; i < 48; i += 2) {
    const angle = (i / 48) * Math.PI * 2;
    const at: Vec3 = [x + Math.cos(angle) * away, 0.004, z + Math.sin(angle) * away];
    b.box('lab-safety', at, [0.1, 0.008, 0.5], { rotation: [0, -angle, 0], solid: false });
  }
  buildConsole(b, [COIL.x - 1.5, 0, -42.2], 'south', BUTTONS);
  b.sign({
    text: 'ALTA TENSIÓN',
    subtitle: 'Bobina de Tesla',
    position: [1, 5.2, FIELDS.z[0] + 0.05],
    rotation: [0, 0, 0],
    width: 3.6,
    height: 0.9,
  });
}
