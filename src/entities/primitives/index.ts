import { IDENTITY, ZERO } from '@/core/math';
import type { PlacedShape, Shape } from '@/core/shapes';
import type { ParamSpec, PartDefinition } from '../types';

const length = (key: string, label: string, value: number): ParamSpec => ({
  key,
  label,
  unit: 'm',
  default: value,
  min: 0.02,
  max: 20,
});

const single = (shape: Shape): readonly PlacedShape[] => [
  { shape, position: ZERO, rotation: IDENTITY },
];

export const primitives: readonly PartDefinition[] = [
  {
    type: 'primitive.box',
    name: 'Cubo',
    category: 'construction',
    params: [length('width', 'Ancho', 1), length('height', 'Alto', 1), length('depth', 'Fondo', 1)],
    defaultMaterial: 'wood',
    shapes: (p) => single({ kind: 'box', width: p.width!, height: p.height!, depth: p.depth! }),
  },
  {
    type: 'primitive.sphere',
    name: 'Esfera',
    category: 'construction',
    params: [length('radius', 'Radio', 0.5)],
    defaultMaterial: 'rubber',
    shapes: (p) => single({ kind: 'sphere', radius: p.radius! }),
  },
  {
    type: 'primitive.cylinder',
    name: 'Cilindro',
    category: 'construction',
    params: [length('radius', 'Radio', 0.5), length('height', 'Alto', 1)],
    defaultMaterial: 'steel',
    shapes: (p) => single({ kind: 'cylinder', radius: p.radius!, height: p.height! }),
  },
  {
    type: 'primitive.cone',
    name: 'Cono',
    category: 'construction',
    params: [length('radius', 'Radio', 0.5), length('height', 'Alto', 1)],
    defaultMaterial: 'plastic',
    shapes: (p) => single({ kind: 'cone', radius: p.radius!, height: p.height! }),
  },
];
