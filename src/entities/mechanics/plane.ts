import { IDENTITY, quatFromEuler, type Vec3 } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import { choice, length } from '../params';
import type { PartDefinition, VehicleWheel } from '../types';

const ACROSS = quatFromEuler(0, 0, Math.PI / 2);

/** Triciclo: una rueda delante, que gira, y dos justo detrás del centro de masas. */
const cabinWheels = (s: number): VehicleWheel[] => [
  {
    at: [0, s * -0.26, s * -0.36],
    radius: s * 0.065,
    width: s * 0.04,
    steers: true,
    drives: false,
  },
  ...[-1, 1].map((side) => ({
    at: [side * s * 0.27, s * -0.25, s * 0.25] as Vec3,
    radius: s * 0.075,
    width: s * 0.05,
    steers: false,
    drives: true,
  })),
];

/** Cabina abierta, de tubo y chapa: el piloto delante y el motor detrás. */
function cabinShapes(s: number): PlacedShape[] {
  const box = (width: number, height: number, depth: number, position: Vec3, tilt = 0) => ({
    shape: { kind: 'box' as const, width: width * s, height: height * s, depth: depth * s },
    position: position.map((n) => n * s) as unknown as Vec3,
    rotation: tilt ? quatFromEuler(tilt, 0, 0) : IDENTITY,
  });
  const wheels = cabinWheels(s).flatMap(({ at: position, radius, width }): PlacedShape[] => [
    {
      shape: { kind: 'tube', radius, innerRadius: radius * 0.82, height: width },
      position,
      rotation: ACROSS,
      wheel: true,
    },
    {
      shape: { kind: 'cylinder', radius: radius * 0.82, height: width * 0.12 },
      position,
      rotation: ACROSS,
      wheel: true,
    },
  ]);
  return [
    // Suelo, costados bajos y morro.
    box(0.32, 0.004, 0.68, [0, -0.165, -0.06]),
    ...[-1, 1].map((side) => box(0.003, 0.12, 0.6, [side * 0.1635, -0.105, -0.02])),
    box(0.32, 0.003, 0.24, [0, -0.09, -0.43], -0.5),
    box(0.32, 0.004, 0.13, [0, -0.156, -0.465], 0.13),
    // Parabrisas: solo su marco.
    ...[-1, 1].map((side) => box(0.012, 0.16, 0.012, [side * 0.155, 0.005, -0.37], 0.35)),
    box(0.322, 0.012, 0.012, [0, 0.078, -0.342]),
    // Asiento.
    box(0.18, 0.004, 0.16, [0, -0.13, -0.07]),
    box(0.18, 0.2, 0.004, [0, -0.035, 0.025], 0.15),
    // Palanca de mando.
    box(0.012, 0.12, 0.012, [0, -0.1, -0.21]),
    // Bancada del motor, y el arranque de la cola.
    box(0.2, 0.006, 0.16, [0, -0.124, 0.345]),
    box(0.03, 0.03, 0.2, [0, -0.146, 0.345]),
    // Patas del tren.
    box(0.03, 0.09, 0.02, [0, -0.205, -0.36]),
    box(0.5, 0.016, 0.03, [0, -0.215, 0.25]),
    box(0.05, 0.045, 0.03, [0, -0.187, 0.25]),
    ...wheels,
  ];
}

/** Brazo largo con una deriva y un estabilizador al final. El origen, en medio de todo. */
function tailShapes(long: number, span: number): PlacedShape[] {
  const chord = span * CHORD;
  const fin = span * FIN;
  const box = (width: number, height: number, depth: number, position: Vec3) => ({
    shape: { kind: 'box' as const, width, height, depth },
    position,
    rotation: IDENTITY,
  });
  const beam = span * 0.03;
  const end = long / 2 - chord / 2;
  return [
    box(beam, beam, long, [0, 0, 0]),
    box(span, span * 0.01, chord, [0, beam * 0.75, end]),
    box(span * 0.012, fin, chord * 0.9, [0, beam * 0.9 + fin / 2, end]),
  ];
}
/** Cuerda y alto de la deriva, en partes de su envergadura. */
const CHORD = 0.25;
const FIN = 0.4;

export const planeParts: readonly PartDefinition[] = [
  {
    type: 'vehicle.cabin',
    name: 'Cabina de avioneta',
    keywords: 'avion volar piloto fuselaje aeroplano ultraligero triciclo conducir',
    category: 'motors',
    params: [
      length('size', 'Tamaño', 2.6, [0, 1, 2]),
      choice('crumple', 'Morro', ['Se aplasta', 'Rígido']),
    ],
    defaultMaterial: 'aluminium',
    shapes: ({ size: s }) => cabinShapes(s!),
    vehicle: ({ size: s, crumple }) => ({
      wheels: cabinWheels(s!),
      seat: [0, s! * 0.13, s! * -0.07],
      deck: { at: [0, s! * -0.121, s! * 0.345], width: s! * 0.2, depth: s! * 0.16 },
      roof: [0, s! * -0.161, s! * 0.1],
      tail: [0, s! * -0.146, s! * 0.445],
      ...(crumple !== 1 && {
        crumple: [
          {
            face: s! * -0.535,
            core: s! * -0.42,
            half: s! * 0.16,
            heights: [s! * -0.13, s! * -0.06],
          },
        ],
      }),
    }),
  },
  {
    type: 'mechanics.tail',
    name: 'Cola de avión',
    keywords: 'estabilizador deriva timon profundidad direccion volar avioneta empenaje',
    category: 'mechanics',
    params: [
      { ...length('length', 'Largo', 3, [2]) },
      { ...length('span', 'Envergadura', 2.6, [0, 1]) },
    ],
    defaultMaterial: 'foam',
    shapes: ({ length: l, span }) => tailShapes(l!, span!),
    mount: 'weld',
    airborne: true,
    tail: ({ length: l, span }) => {
      const chord = span! * CHORD;
      const end = l! / 2 - chord / 2;
      return {
        flat: { span: span!, chord, at: [0, span! * 0.0225, end] },
        fin: {
          span: span! * FIN,
          chord: chord * 0.9,
          at: [0, span! * (0.027 + FIN / 2), end],
        },
      };
    },
  },
];
