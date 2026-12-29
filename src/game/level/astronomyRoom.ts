import type { Vec3 } from '@/core/math';
import { SYSTEMS } from '@/systems/astronomy/systems';
import { BUILDING, HALF_D, UPPER_FLOOR } from './dimensions';
import { UPSTAIRS_TABLES } from './experiments/tables';
import { DECOR, type LevelBuilder } from './LevelBuilder';
import { boundsAround, plate } from './switches';

/** Donde va la mesa de órbitas de la sala: en la segunda planta, encima del almacén. */
export const ORRERY_SPOT = { x: 15.6, z: -0.25, floor: UPPER_FLOOR, radius: 1.6 } as const;

/** Entre las dos ventanas de la pared este. */
const PANEL_Z = -0.25;
const WIDTH = 1.7;
/** m: los nombres se leen, y se eligen, también desde el otro lado de la mesa. */
const ACROSS = 8;

/** Sala de astronomía: su rótulo, un botón por cada sistema y las fórmulas de las órbitas. */
export function buildAstronomyRoom(b: LevelBuilder): void {
  const { east, south } = BUILDING;
  const facing: Vec3 = [0, -Math.PI / 2, 0];
  b.sign({
    text: 'ASTRONOMÍA',
    subtitle: 'Elige qué poner en la mesa',
    position: [east - 0.1, UPPER_FLOOR + 2.55, PANEL_Z],
    rotation: facing,
    width: 2.9,
    height: 0.6,
  });
  SYSTEMS.forEach(({ name }, system) => {
    const y = UPPER_FLOOR + 2.1 - system * 0.25;
    const at: Vec3 = [east, y, PANEL_Z];
    const bounds = boundsAround(at, WIDTH, [-1, 0, 0]);
    plate(b, at, [-1, 0, 0], WIDTH, {
      kind: 'orrery',
      system,
      reach: ACROSS,
      action: `Poner en la mesa: ${name}`,
      // Más bajo que otros: están uno encima de otro.
      bounds: {
        min: [bounds.min[0], y - 0.12, bounds.min[2]],
        max: [bounds.max[0], y + 0.12, bounds.max[2]],
      },
    });
    b.sign({
      text: name,
      position: [east - 0.075, y, PANEL_Z],
      rotation: facing,
      width: WIDTH - 0.06,
      height: 0.17,
    });
  });
  const formulas = [
    ['F = G · M · m / d²', 'Gravitación, de Newton'],
    ['T² / a³ = constante', 'Tercera ley de Kepler'],
  ] as const;
  formulas.forEach(([text, subtitle], i) =>
    b.sign({
      text,
      subtitle,
      position: [15.6 + (i ? -1.6 : 1.6), UPPER_FLOOR + 1.9, south - 0.12],
      rotation: [0, Math.PI, 0],
      width: 2.6,
      height: 0.8,
    }),
  );
  const { x, z, floor, radius } = ORRERY_SPOT;
  b.cylinder('lab-petrol', [x, floor + 0.002, z], radius + 0.45, 0.004, DECOR);
  buildDirections(b);
}

/** Cómo llegar: al pie de la escalera y al acabar de subirla. */
function buildDirections(b: LevelBuilder) {
  const { west, north } = BUILDING;
  // Al pie, un panel con lo que hay arriba.
  const sections = [...UPSTAIRS_TABLES.map(({ title }) => title), 'ASTRONOMÍA'];
  const [z, width, top, head, row] = [HALF_D - 1.45, 2.5, 2.45, 0.4, 0.24];
  const height = head + sections.length * row + 0.08;
  b.box('lab-graphite', [west + 0.05, top - height / 2, z], [0.04, height, width], DECOR);
  const line = (text: string, y: number, tall: number) =>
    b.sign({
      text,
      position: [west + 0.08, y, z],
      rotation: [0, Math.PI / 2, 0],
      width: width - 0.1,
      height: tall,
    });
  line('SEGUNDA PLANTA ↑', top - head / 2 - 0.02, head - 0.06);
  sections.forEach((text, i) => line(text, top - head - (i + 0.5) * row, row - 0.03));
  b.sign({
    text: 'ASTRONOMÍA →',
    subtitle: 'Al fondo, a la derecha',
    position: [west + 0.95, UPPER_FLOOR + 2.3, north + 0.05],
    rotation: [0, 0, 0],
    width: 1.6,
    height: 0.42,
  });
}
