import { IDENTITY, ZERO } from '@/core/math';
import type { PlacedShape, Shape } from '@/core/shapes';
import type { Point2 } from '@/core/outline';
import { choice, length } from '../params';
import { outlinesOf } from '../sketch';
import type { ParamSpec, PartDefinition } from '../types';

/** Grosor: solo se cambia desde el inspector, no con el gizmo de escala. */
const thickness = (value: number): ParamSpec => ({
  ...length('thickness', 'Grosor', value, []),
  min: 0.005,
  max: 1,
});

const width = (value: number) => length('width', 'Ancho', value, [0]);
const height = (value: number) => length('height', 'Alto', value, [1]);
const depth = (value: number) => length('depth', 'Fondo', value, [2]);
const radius = (value: number, axes: ParamSpec['axes'] = [0, 2]) =>
  length('radius', 'Radio', value, axes, true);

const at = (shape: Shape, position: PlacedShape['position'] = ZERO): PlacedShape => ({
  shape,
  position,
  rotation: IDENTITY,
});
const box = (w: number, h: number, d: number, position?: PlacedShape['position']) =>
  at({ kind: 'box', width: w, height: h, depth: d }, position);

type ConstructionPart = Omit<PartDefinition, 'category'>;

const parts: readonly ConstructionPart[] = [
  {
    type: 'primitive.box',
    name: 'Cubo',
    keywords: 'caja bloque',
    params: [width(1), height(1), depth(1)],
    defaultMaterial: 'wood',
    shapes: (p) => [box(p.width!, p.height!, p.depth!)],
  },
  {
    type: 'primitive.sphere',
    name: 'Esfera',
    keywords: 'bola pelota',
    params: [radius(0.5, [0, 1, 2])],
    defaultMaterial: 'rubber',
    shapes: (p) => [at({ kind: 'sphere', radius: p.radius! })],
  },
  {
    type: 'primitive.cylinder',
    name: 'Cilindro',
    keywords: 'disco columna rodillo',
    params: [radius(0.5), height(1)],
    defaultMaterial: 'steel',
    shapes: (p) => [at({ kind: 'cylinder', radius: p.radius!, height: p.height! })],
  },
  {
    type: 'primitive.cone',
    name: 'Cono',
    keywords: 'punta',
    params: [radius(0.5), height(1)],
    defaultMaterial: 'plastic',
    shapes: (p) => [at({ kind: 'cone', radius: p.radius!, height: p.height! })],
  },
  {
    type: 'primitive.plate',
    name: 'Plancha',
    keywords: 'plano tabla placa suelo pared',
    params: [width(2), height(0.05), depth(2)],
    defaultMaterial: 'steel',
    shapes: (p) => [box(p.width!, p.height!, p.depth!)],
  },
  {
    type: 'primitive.ramp',
    name: 'Rampa',
    keywords: 'cuña pendiente',
    params: [width(1), height(0.5), depth(1.5)],
    defaultMaterial: 'wood',
    shapes: (p) => [at({ kind: 'wedge', width: p.width!, height: p.height!, depth: p.depth! })],
  },
  {
    type: 'primitive.bar',
    name: 'Barra',
    keywords: 'varilla poste palo',
    params: [radius(0.05), height(2)],
    defaultMaterial: 'steel',
    shapes: (p) => [at({ kind: 'cylinder', radius: p.radius!, height: p.height! })],
  },
  {
    type: 'primitive.tube',
    name: 'Tubo',
    keywords: 'tuberia cañería hueco',
    params: [radius(0.25), height(2), thickness(0.03)],
    defaultMaterial: 'copper',
    shapes: (p) => [
      at({
        kind: 'tube',
        radius: p.radius!,
        // Siempre queda hueco, aunque el grosor pedido sea mayor que el radio.
        innerRadius: Math.max(p.radius! - p.thickness!, p.radius! * 0.1),
        height: p.height!,
      }),
    ],
  },
  {
    type: 'structure.beam',
    name: 'Viga en H',
    keywords: 'estructura perfil acero',
    params: [width(3), height(0.3), depth(0.3), thickness(0.03)],
    defaultMaterial: 'steel',
    shapes: ({ width: w, height: h, depth: d, thickness: t }) => {
      const flange = Math.min(t!, h! * 0.45);
      const web = Math.min(t!, d!);
      const y = (h! - flange) / 2;
      return [
        box(w!, flange, d!, [0, y, 0]),
        box(w!, flange, d!, [0, -y, 0]),
        box(w!, h! - flange * 2, web),
      ];
    },
  },
  {
    type: 'structure.bracket',
    name: 'Escuadra',
    keywords: 'estructura angulo soporte L',
    params: [width(0.2), height(0.5), depth(0.5), thickness(0.03)],
    defaultMaterial: 'steel',
    shapes: ({ width: w, height: h, depth: d, thickness: t }) => {
      const base = Math.min(t!, h! * 0.9);
      const back = Math.min(t!, d! * 0.9);
      return [
        box(w!, base, d!, [0, (base - h!) / 2, 0]),
        box(w!, h! - base, back, [0, base / 2, (back - d!) / 2]),
      ];
    },
  },
  {
    type: 'structure.frame',
    name: 'Marco',
    keywords: 'estructura portico puerta ventana',
    params: [width(2), height(2), depth(0.15), thickness(0.15)],
    defaultMaterial: 'wood',
    shapes: ({ width: w, height: h, depth: d, thickness: t }) => {
      const side = Math.min(t!, w! * 0.45, h! * 0.45);
      const x = (w! - side) / 2;
      const y = (h! - side) / 2;
      return [
        box(w!, side, d!, [0, y, 0]),
        box(w!, side, d!, [0, -y, 0]),
        box(side, h! - side * 2, d!, [x, 0, 0]),
        box(side, h! - side * 2, d!, [-x, 0, 0]),
      ];
    },
  },
  {
    type: 'custom.profile',
    name: 'Pieza a medida',
    keywords: 'dibujar perfil contorno extruir sketchup propia crear diseñar agujero',
    params: [width(0.5), { ...height(0.1), label: 'Grosor' }, depth(0.5)],
    defaultMaterial: 'steel',
    sketch: 'profile',
    shapes: (p) => [at({ kind: 'extrusion', ...outlinesOf(p, 'profile'), height: p.height! })],
    // Con un agujero para el eje se monta como una rueda; lo demás se le pone donde se señale.
    mount: (p) => (p.hub ? 'hinge' : undefined),
  },
  {
    type: 'custom.turned',
    name: 'Pieza torneada',
    keywords: 'torno revolucion dibujar perfil copa jarron peonza polea rueda tobera cuenco propia',
    params: [choice('axle', 'Montaje', ['Suelta', 'En un eje']), radius(0.3), height(0.2)],
    defaultMaterial: 'steel',
    sketch: 'turned',
    shapes: (p) => [
      at({
        kind: 'revolution',
        // En la hoja, hacia abajo es positivo.
        outline: outlinesOf(p, 'turned').outline.map(([r, y]): Point2 => [r, -y]),
      }),
    ],
    mount: (p) => (p.axle ? 'hinge' : undefined),
    spindle: { joint: 'weld', seat: ({ height: h }) => h! / 2 },
  },
];

export const primitives: readonly PartDefinition[] = parts.map((part) => ({
  ...part,
  category: 'construction',
}));
