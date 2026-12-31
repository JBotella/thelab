import { outerRadius, rootRadius } from '@/core/gear';
import { add, IDENTITY, multiply, quatFromEuler, rotate, type Vec3 } from '@/core/math';
import type { PlacedShape, Shape } from '@/core/shapes';
import { terminal } from '../building';
import { choice, length, quantity } from '../params';
import { ratedSpin } from '@/systems/flight/Propeller';
import type { CrumpleZone, VehicleWheel, ParamSpec, PartDefinition, PartParams } from '../types';

const at = (shape: Shape, position: Vec3 = [0, 0, 0], yaw = 0): PlacedShape => ({
  shape,
  position,
  rotation: yaw ? quatFromEuler(0, yaw, 0) : IDENTITY,
});

const cylinderAt = (radius: number, height: number, position: Vec3) =>
  at({ kind: 'cylinder', radius, height }, position);
const cylinder = (radius: number, height: number, y = 0) => cylinderAt(radius, height, [0, y, 0]);

/** Altura del relieve de las caras. Además de decorar, deja ver que la pieza gira. */
const reliefOf = (thickness: number) => Math.min(0.012, thickness * 0.12);

/** Cubo central y tornillos sobre la cara superior de un disco centrado en el origen. */
function faceRelief(radius: number, thickness: number): PlacedShape[] {
  const relief = reliefOf(thickness);
  const y = (thickness + relief) / 2;
  const bolt = Math.min(radius * 0.09, 0.05);
  return [
    cylinder(radius * 0.3, relief, y),
    ...Array.from({ length: 5 }, (_, i) => {
      const angle = (i / 5) * 2 * Math.PI;
      const distance = radius * 0.6;
      return at({ kind: 'cylinder', radius: bolt, height: relief }, [
        Math.cos(angle) * distance,
        y,
        Math.sin(angle) * distance,
      ]);
    }),
  ];
}

const thickness = (value: number) => length('height', 'Grosor', value, [1]);
const radius = (value: number) => length('radius', 'Radio', value, [0, 2], true);

const teeth: ParamSpec = {
  key: 'teeth',
  label: 'Dientes',
  unit: '',
  default: 16,
  min: 8,
  max: 120,
  axes: [0, 2],
  isRadius: false,
  integer: true,
};
const module: ParamSpec = {
  ...length('module', 'Módulo', 0.04, []),
  min: 0.005,
  max: 0.25,
};

/** Eje de un motor de gasolina: grueso, para que se vea dónde montar las cosas. */
const engineShaft = (size: number) => ({
  radius: Math.min(0.045, size * 0.09),
  bottom: size * 0.24,
  top: size * 0.502,
});

/** Donde se apoya lo que se monte en el motor, medido desde su centro. */
/** Las de delante giran con el volante; las de detrás empujan. */
const kartWheels = (size: number): VehicleWheel[] =>
  [-1, 1].flatMap((end) =>
    [-1, 1].map((side) => ({
      at: [side * size * 0.26, size * -0.115, end * size * 0.32] as Vec3,
      radius: size * 0.09,
      width: size * 0.07,
      steers: end < 0,
      drives: end > 0,
    })),
  );

/** Plataforma del motor. Entre las dos ruedas de atrás: caben un motor y su batería. */
const kartDeck = (size: number) => ({
  at: [0, size * -0.09, size * 0.335] as Vec3,
  width: size * 0.43,
  depth: size * 0.2,
});

/** Los morros que puede llevar un coche. */
const [LONG, RIGID] = [1, 2];
/** Veces su tamaño que asoma la punta de cada uno. */
const [SHORT_NOSE, LONG_NOSE] = [0.46, 0.63];

/** Lo que se aplasta antes de llegar a los pies; detrás, con el motor, solo el parachoques. */
const kartCrumple = (s: number, isLong: boolean): CrumpleZone[] => [
  {
    face: s * -(isLong ? LONG_NOSE : SHORT_NOSE),
    core: s * -0.4,
    half: s * 0.25,
    heights: [s * -0.115, s * -0.06],
  },
  { face: s * 0.46, core: s * 0.4, half: s * 0.25, heights: [s * -0.115] },
];

/** Un chasis con volante, asiento y, detrás, una plataforma para el motor. El suelo queda a -0,205. */
function kartShapes(s: number, isLong: boolean): PlacedShape[] {
  const box = (width: number, height: number, depth: number, position: Vec3, tilt = 0) => ({
    shape: { kind: 'box' as const, width: width * s, height: height * s, depth: depth * s },
    position: position.map((n) => n * s) as unknown as Vec3,
    rotation: tilt ? quatFromEuler(tilt, 0, 0) : IDENTITY,
  });
  const across = quatFromEuler(0, 0, Math.PI / 2);
  const wheels = kartWheels(s).flatMap(({ at: position, radius, width }): PlacedShape[] => [
    {
      shape: { kind: 'tube', radius, innerRadius: radius * 0.78, height: width },
      position,
      rotation: across,
      wheel: true,
    },
    {
      shape: { kind: 'cylinder', radius: radius * 0.78, height: width * 0.15 },
      position,
      rotation: across,
      wheel: true,
    },
  ]);
  // Dos cajones huecos que se arrugan, con su chapa y el parachoques en la punta.
  const nose = [
    box(0.5, 0.05, 0.02, [0, -0.11, 0.01 - LONG_NOSE]),
    ...[-1, 1].map((side) => box(0.045, 0.035, 0.18, [side * 0.17, -0.115, -0.53])),
    box(0.42, 0.006, 0.2, [0, -0.082, -0.525], 0.1),
  ];
  return [
    box(0.32, 0.006, 0.62, [0, -0.135, 0]),
    ...[-1, 1].map((side) => box(0.02, 0.025, 0.88, [side * 0.17, -0.13, 0])),
    ...[-1, 1].map((end) => box(0.44, 0.02, 0.02, [0, -0.115, end * 0.32])),
    box(0.5, 0.04, 0.02, [0, -0.115, 0.45]),
    ...(isLong ? nose : [box(0.5, 0.04, 0.02, [0, -0.115, -0.45])]),
    // El morro.
    box(0.28, 0.006, 0.24, [0, -0.06, -0.33], 0.35),
    // Asiento.
    box(0.2, 0.012, 0.18, [0, -0.095, 0.06]),
    box(0.2, 0.2, 0.01, [0, 0, 0.16], 0.15),
    box(0.1, 0.05, 0.04, [0, 0.115, 0.185]),
    // La plataforma del motor, sobre dos largueros.
    box(0.43, 0.008, 0.2, [0, -0.094, 0.335]),
    ...[-1, 1].map((side) => box(0.02, 0.02, 0.2, [side * 0.1, -0.108, 0.335])),
    // Columna y volante.
    {
      shape: { kind: 'cylinder', radius: s * 0.008, height: s * 0.2 },
      position: [0, s * -0.03, s * -0.17],
      rotation: quatFromEuler(0.9, 0, 0),
    },
    {
      shape: { kind: 'tube', radius: s * 0.065, innerRadius: s * 0.052, height: s * 0.012 },
      position: [0, s * 0.032, s * -0.092],
      rotation: quatFromEuler(0.9, 0, 0),
    },
    ...wheels,
  ];
}

/** rad que lleva levantado un ala: así ya sostiene con lo que la lleva en llano. */
const WING_TILT = 0.14;
/** Perfil de un ala, para una cuerda de 1 m: grosor y distancia al centro, hacia atrás. */
const AIRFOIL: readonly (readonly [number, number])[] = [
  [0, -0.5],
  [0.035, -0.47],
  [0.056, -0.4],
  [0.066, -0.25],
  [0.062, -0.05],
  [0.045, 0.2],
  [0, 0.5],
  [-0.012, 0.2],
  [-0.022, -0.05],
  [-0.028, -0.3],
  [-0.022, -0.44],
];

function wingShapes({ span, chord, height, ailerons }: PartParams): PlacedShape[] {
  const s = height! / 1.35;
  const between = Math.min(span! * 0.5, 0.748 * s);
  const top = height! / 2;
  const tilted = quatFromEuler(WING_TILT, 0, 0);
  // Bajan un poco del borde de salida, para que se vean.
  const flap = (side: number): PlacedShape => ({
    shape: { kind: 'box', width: span! * 0.3, height: chord! * 0.018, depth: chord! * 0.16 },
    position: add([0, top, 0], rotate(tilted, [side * span! * 0.33, 0, chord! * 0.56])),
    rotation: tilted,
  });
  return [
    ...(ailerons === 1 ? [flap(-1), flap(1)] : []),
    {
      shape: {
        kind: 'extrusion',
        // Tumbado: lo que era ancho del contorno es ahora hacia abajo.
        outline: AIRFOIL.map(([thick, back]) => [-thick * chord!, back * chord!] as const),
        holes: [],
        height: span!,
      },
      position: [0, top, 0],
      rotation: multiply(quatFromEuler(WING_TILT, 0, 0), quatFromEuler(0, 0, -Math.PI / 2)),
    },
    ...[-1, 1].flatMap((side) => [
      cylinderAt(0.02 * s, height!, [(side * between) / 2, 0, 0]),
      at({ kind: 'box', width: 0.08 * s, height: 0.02 * s, depth: 0.2 * s }, [
        (side * between) / 2,
        -top + 0.01 * s,
        0,
      ]),
    ]),
  ];
}

/** Motor de hélice: la altura de su eje sobre la base, y el sitio de las palas. */
const pylonOf = (radius: number) => radius * 1.15;
const propellerAt = (radius: number): Vec3 => [0, pylonOf(radius) / 2, radius * 0.375];

function propellerShapes({ radius: r, sense }: PartParams): PlacedShape[] {
  const [, y, z] = propellerAt(r!);
  const pylon = pylonOf(r!);
  const s = r! / 0.8;
  const along = quatFromEuler(Math.PI / 2, 0, 0);
  const turned = (radius: number, height: number, back: number, wheel = false): PlacedShape => ({
    shape: { kind: 'cylinder', radius, height },
    position: [0, y, back],
    rotation: along,
    ...(wheel && { wheel }),
  });
  const hub = 0.07 * s;
  const twist = sense === 1 ? -0.35 : 0.35;
  return [
    at({ kind: 'box', width: 0.2 * s, height: 0.03 * s, depth: 0.36 * s }, [
      0,
      -pylon / 2 + 0.015 * s,
      0,
    ]),
    at({ kind: 'box', width: 0.05 * s, height: pylon, depth: 0.12 * s }, [0, 0, 0]),
    turned(0.11 * s, 0.3 * s, 0),
    ...[-0.09, -0.03, 0.03, 0.09].map((back) => turned(0.135 * s, 0.018 * s, back * s)),
    turned(0.03 * s, z - 0.1 * s, z / 2 + 0.05 * s),
    turned(hub, 0.08 * s, z, true),
    ...[-1, 1].map((side): PlacedShape => {
      const long = r! - hub * 0.8;
      return {
        shape: { kind: 'box', width: long, height: r! * 0.14, depth: 0.012 * s },
        position: [side * (hub * 0.8 + long / 2), y, z],
        // Van torcidas al revés una que otra: así las dos echan el aire hacia atrás.
        rotation: quatFromEuler(side * twist, 0, 0),
        wheel: true,
      };
    }),
  ];
}

/** Medidas de lo que se mueve dentro del motor transparente. */
const strokesOf = (size: number) => ({
  crank: size * 0.09,
  rod: size * 0.27,
  bore: size * 0.12,
  head: size * 0.45,
});
const motorSeat = (height: number) => height / 2 + Math.min(0.01, height * 0.025);
const shaftOf = (height: number) => Math.min(0.12, height * 0.3);

const motorBase = (height: number) => Math.min(0.04, height * 0.1);
const motorDrive = ({ speed, torque }: PartParams) => ({
  speed: (speed! * 2 * Math.PI) / 60,
  torque: torque!,
});

/** Un solo engranaje que se estrecha hacia arriba a 45°: el radio pierde lo que sube. */
/** Parte del grosor de un cónico que lleva dientes: abajo, la cara ancha. Encima, el cubo. */
const BEVEL_FACE = 0.6;

/**
 * Medidas de un cónico. Los dientes van en una franja de la cara ancha y se estrechan hacia el
 * vértice del cono, a 45° (nunca por debajo de un tercio del radio). Encima, un cubo liso para el eje.
 */
function bevelOf({ teeth: n, module: m, height: h }: PartParams) {
  const base = (n! * m!) / 2;
  const face = h! * BEVEL_FACE;
  const slope = Math.min(1, (base * 2) / 3 / face);
  const top = base - slope * face;
  return {
    base,
    face,
    slope,
    /** Altura del centro de la franja dentada respecto al de la pieza. */
    faceY: face / 2 - h! / 2,
    taper: top / base,
    hub: { radius: top * 0.6, height: h! - face },
  };
}

function bevelShapes(params: PartParams): PlacedShape[] {
  const { teeth: n, module: m, height: h } = params;
  const { face, faceY, taper, hub } = bevelOf(params);
  const teeth = { kind: 'gear', teeth: n!, module: m!, height: face, bevel: true, taper } as const;
  const boss = { kind: 'cylinder', radius: hub.radius, height: hub.height } as const;
  return [at(teeth, [0, faceY, 0]), at(boss, [0, h! / 2 - hub.height / 2, 0])];
}

const drumFlange = (height: number) => height * 0.08;

/** Medidas del gancho para un tamaño de 1 m. Arriba, el ojo por el que se ata la cuerda. */
const HOOK = {
  eye: 0.36,
  /** Centro de la curva y su radio. */
  bowl: [0.2, -0.16] as const,
  bend: 0.2,
  /** Donde se apoya el pestillo, y la punta a la que llega. */
  pivot: [0.04, -0.02] as const,
  tip: [0.4, -0.06] as const,
};

function hookShapes(s: number): PlacedShape[] {
  const thick = s * 0.08;
  const [cx, cy] = HOOK.bowl;
  const bar = (x: number, y: number, long: number, angle: number): PlacedShape => ({
    shape: { kind: 'box', width: long * s, height: thick, depth: thick },
    position: [x * s, y * s, 0],
    rotation: quatFromEuler(0, 0, angle),
  });
  // La curva, en tramos rectos de la izquierda (vástago) a la derecha (punta).
  const arc = Array.from({ length: 6 }, (_, i) => {
    const angle = Math.PI + ((i + 0.5) / 6) * Math.PI;
    const x = cx + Math.cos(angle) * HOOK.bend;
    const y = cy + Math.sin(angle) * HOOK.bend;
    return bar(x, y, HOOK.bend * (Math.PI / 6) * 1.15, angle + Math.PI / 2);
  });
  return [
    {
      shape: { kind: 'tube', radius: s * 0.13, innerRadius: s * 0.075, height: s * 0.06 },
      position: [0, HOOK.eye * s, 0],
      rotation: quatFromEuler(Math.PI / 2, 0, 0),
    },
    cylinder(s * 0.045, s * 0.42, s * 0.06),
    ...arc,
    bar(cx + HOOK.bend, cy + 0.05, 0.1, Math.PI / 2),
  ];
}

/**
 * Carro de viga de un largo `s`. Su Y local se aleja de la viga: las ruedas la tocan en y = 0 y
 * el ojo para la cuerda queda en el otro extremo.
 */
function trolleyShapes(s: number): PlacedShape[] {
  const across = quatFromEuler(Math.PI / 2, 0, 0);
  const wheels = [-1, 1].flatMap((x) =>
    [-1, 1].map((z): PlacedShape => ({
      shape: { kind: 'cylinder', radius: s * 0.09, height: s * 0.06 },
      position: [x * s * 0.3, s * 0.09, z * s * 0.2],
      rotation: across,
    })),
  );
  const plates = [-1, 1].map((z) =>
    at({ kind: 'box', width: s * 0.9, height: s * 0.3, depth: s * 0.03 }, [
      0,
      s * 0.17,
      z * s * 0.25,
    ]),
  );
  return [
    ...wheels,
    ...plates,
    at({ kind: 'box', width: s * 0.5, height: s * 0.14, depth: s * 0.5 }, [0, s * 0.36, 0]),
    {
      shape: { kind: 'tube', radius: s * 0.07, innerRadius: s * 0.04, height: s * 0.03 },
      position: [0, s * 0.5, 0],
      rotation: across,
    },
  ];
}

/** Un motor eléctrico, con las medidas y la potencia con las que se elige. */
const electricMotor = ({
  type,
  name,
  keywords,
  ...size
}: {
  type: string;
  name: string;
  keywords: string;
  radius: number;
  height: number;
  speed: number;
  torque: number;
  voltage: number;
}): PartDefinition => ({
  type,
  name,
  keywords,
  category: 'motors',
  params: [
    radius(size.radius),
    length('height', 'Alto', size.height, [1]),
    quantity('speed', 'Velocidad', 'rpm', size.speed, [-10_000, 10_000]),
    quantity('torque', 'Par', 'N·m', size.torque, [0, 100_000]),
    quantity('voltage', 'Tensión nominal', 'V', size.voltage, [0.1, 1000]),
  ],
  defaultMaterial: 'plastic',
  shapes: ({ radius: r, height: h }) => {
    const base = motorBase(h!);
    const rib = {
      kind: 'box',
      width: r! * 0.1,
      height: (h! - base) * 0.7,
      depth: r! * 0.12,
    } as const;
    return [
      at({ kind: 'box', width: r! * 2, height: base, depth: r! * 2 }, [0, (base - h!) / 2, 0]),
      cylinder(r! * 0.88, h! - base, base / 2),
      // Aletas de refrigeración.
      ...Array.from({ length: 12 }, (_, i) => {
        const angle = (i / 12) * 2 * Math.PI;
        const distance = r! * 0.88 + rib.width / 2;
        return at(rib, [Math.cos(angle) * distance, base / 2, -Math.sin(angle) * distance], angle);
      }),
      cylinder(Math.min(0.045, r! * 0.3), shaftOf(h!), (h! + shaftOf(h!)) / 2),
    ];
  },
  mount: 'weld',
  spindle: { joint: 'hinge', seat: ({ height: h }) => motorSeat(h!) },
  drive: motorDrive,
  electrical: ({ voltage, ...params }) => {
    const { radius: r, height: h } = params;
    const y = motorBase(h!) - h! / 2;
    const terminal = (name: string, side: number) =>
      ({ id: name, name, position: [side * r! * 0.8, y, r! * 0.8], size: r! * 0.11 }) as const;
    return {
      ports: [[terminal('+', 1), { ...terminal('-', -1), name: '−' }]],
      model: { kind: 'motor', voltage: voltage!, ...motorDrive(params) },
    };
  },
});

export const mechanics: readonly PartDefinition[] = [
  {
    type: 'mechanics.gear',
    name: 'Engranaje',
    keywords: 'rueda dentada piñon transmision diente',
    category: 'mechanics',
    params: [teeth, module, thickness(0.1)],
    defaultMaterial: 'steel',
    shapes: ({ teeth: n, module: m, height: h }) => [
      at({ kind: 'gear', teeth: n!, module: m!, height: h! }),
      ...faceRelief(rootRadius({ teeth: n!, module: m! }), h!),
    ],
    mount: 'hinge',
    spindle: { joint: 'weld', seat: ({ height: h }) => h! / 2 + reliefOf(h!) },
    rotor: ({ teeth: n, module: m, height: h }) => ({
      kind: 'gear',
      teeth: n!,
      module: m!,
      height: h!,
      reach: outerRadius({ teeth: n!, module: m! }),
    }),
  },
  {
    type: 'mechanics.bevel',
    name: 'Engranaje cónico',
    keywords: 'conico angulo recto esquina diferencial taladro transmision diente',
    category: 'mechanics',
    params: [teeth, module, thickness(0.1)],
    defaultMaterial: 'steel',
    shapes: bevelShapes,
    mount: 'hinge',
    spindle: { joint: 'weld', seat: ({ height: h }) => h! / 2 },
    rotor: (params) => {
      const { base, face, slope, faceY } = bevelOf(params);
      return {
        kind: 'bevel',
        radius: base - (slope * face) / 2,
        height: face,
        module: params.module!,
        slope,
        faceY,
      };
    },
  },
  {
    type: 'mechanics.axle',
    name: 'Eje',
    keywords: 'arbol varilla transmision',
    category: 'mechanics',
    params: [radius(0.05), length('height', 'Largo', 1, [1])],
    defaultMaterial: 'steel',
    shapes: ({ radius: r, height: h }) => [cylinder(r!, h!)],
    mount: 'hinge',
    spindle: { joint: 'weld', seat: null },
  },
  {
    type: 'mechanics.wheel',
    name: 'Rueda',
    keywords: 'neumatico coche',
    category: 'mechanics',
    params: [radius(0.4), thickness(0.2)],
    defaultMaterial: 'rubber',
    shapes: ({ radius: r, height: h }) => [cylinder(r!, h!), ...faceRelief(r!, h!)],
    mount: 'hinge',
    spindle: { joint: 'weld', seat: ({ height: h }) => h! / 2 + reliefOf(h!) },
  },
  {
    type: 'mechanics.blades',
    name: 'Aspas',
    keywords: 'aerogenerador molino viento eolica helice energia renovable',
    category: 'mechanics',
    params: [radius(0.8), thickness(0.14)],
    defaultMaterial: 'plastic-white',
    shapes: ({ radius: r, height: h }) => {
      const hub = Math.min(r! * 0.12, 0.2);
      const chord = Math.min(r! * 0.13, h! * 0.95);
      const reach = r! * 0.98 - hub * 0.8;
      return [
        cylinder(hub, h! * 0.8, h! * -0.1),
        cylinder(hub * 0.6, h! * 0.2, h! * 0.4),
        ...Array.from({ length: 3 }, (_, i): PlacedShape => {
          const angle = (i / 3) * 2 * Math.PI;
          const middle = hub * 0.8 + reach / 2;
          return {
            shape: { kind: 'box', width: reach, height: chord * 0.16, depth: chord },
            position: [Math.cos(angle) * middle, 0, -Math.sin(angle) * middle],
            // Van algo torcidas: por eso el viento, al pasar, las empuja de lado.
            rotation: multiply(quatFromEuler(0, angle, 0), quatFromEuler(0.35, 0, 0)),
          };
        }),
      ];
    },
    mount: 'hinge',
    spindle: { joint: 'weld', seat: ({ height: h }) => h! / 2 },
    blades: ({ radius: r }) => ({ radius: r! }),
  },
  {
    type: 'mechanics.pulley',
    name: 'Polea',
    keywords: 'correa transmision',
    category: 'mechanics',
    params: [radius(0.3), thickness(0.12)],
    defaultMaterial: 'copper',
    shapes: ({ radius: r, height: h }) => {
      const flange = h! * 0.2;
      const y = (h! - flange) / 2;
      return [
        cylinder(r!, flange, y),
        cylinder(r! * 0.85, h! - flange * 2),
        cylinder(r!, flange, -y),
        ...faceRelief(r!, h!),
      ];
    },
    mount: 'hinge',
    spindle: { joint: 'weld', seat: ({ height: h }) => h! / 2 + reliefOf(h!) },
    rotor: ({ radius: r, height: h }) => ({ kind: 'pulley', radius: r! * 0.85, height: h! }),
  },
  {
    type: 'mechanics.drum',
    name: 'Tambor',
    keywords: 'cabrestante torno malacate enrollar cuerda grua polipasto',
    category: 'mechanics',
    params: [radius(0.12), length('height', 'Ancho', 0.36, [1])],
    defaultMaterial: 'steel',
    shapes: ({ radius: r, height: h }) => {
      const flange = drumFlange(h!);
      const y = (h! - flange) / 2;
      return [
        cylinder(r! * 1.7, flange, y),
        cylinder(r!, h! - flange * 2),
        cylinder(r! * 1.7, flange, -y),
      ];
    },
    mount: 'hinge',
    spindle: { joint: 'weld', seat: ({ height: h }) => h! / 2 },
    // También se puede mover con una correa.
    rotor: ({ radius: r, height: h }) => ({ kind: 'pulley', radius: r!, height: h! }),
    winch: ({ radius: r, height: h }) => ({ radius: r!, width: h! - drumFlange(h!) * 2 }),
  },
  {
    type: 'mechanics.hook',
    name: 'Gancho',
    keywords: 'grua colgar carga enganchar polipasto',
    category: 'mechanics',
    params: [length('size', 'Tamaño', 0.3, [0, 1, 2])],
    defaultMaterial: 'steel',
    shapes: ({ size: s }) => hookShapes(s!),
    control: { label: 'Cerrado', unit: '', default: 1, min: 0, max: 1, step: 1 },
    grips: true,
    handle: ({ size: s }) => {
      // Pestillo: del vástago a la punta. Abierto, se mete hacia dentro.
      const [x, y] = [HOOK.tip[0] * s!, (HOOK.tip[1] - HOOK.pivot[1]) * s!];
      const long = Math.hypot(x, y);
      return {
        shapes: [
          {
            shape: { kind: 'box', width: long, height: s! * 0.025, depth: s! * 0.05 },
            position: [x / 2, y / 2, 0],
            rotation: quatFromEuler(0, 0, Math.atan2(y, x)),
          },
        ],
        pivot: [HOOK.pivot[0] * s!, HOOK.pivot[1] * s!, 0],
        axis: [0, 0, 1],
        from: -0.9,
        to: 0,
      };
    },
  },
  {
    type: 'mechanics.trolley',
    name: 'Carro de viga',
    keywords: 'puente grua polipasto carril viga techo colgar desplazar',
    category: 'mechanics',
    params: [
      length('size', 'Largo', 0.5, [0, 1, 2]),
      quantity('speed', 'Velocidad', 'm/s', 0.5, [0.01, 5]),
    ],
    defaultMaterial: 'steel',
    shapes: ({ size: s }) => trolleyShapes(s!),
    mount: 'slider',
    control: { label: 'Marcha', unit: '', default: 0, min: -1, max: 1, step: 1 },
    trolley: ({ speed }) => ({ speed: speed! }),
  },
  {
    type: 'motor.servo',
    name: 'Servo',
    keywords: 'servomotor angulo posicion brazo robot girar',
    category: 'motors',
    params: [
      length('size', 'Tamaño', 0.2, [0, 1]),
      quantity('torque', 'Par', 'N·m', 200, [0, 100_000]),
    ],
    defaultMaterial: 'plastic',
    shapes: ({ size: s }) => {
      const body = s! * 0.8;
      const ear = { kind: 'box', width: s! * 1.4, height: s! * 0.06, depth: s! * 0.5 } as const;
      return [
        at({ kind: 'box', width: s!, height: body, depth: s! * 0.5 }, [0, -s! * 0.1, 0]),
        at(ear, [0, s! * 0.12, 0]),
        cylinder(s! * 0.12, s! * 0.1, s! * 0.35),
      ];
    },
    mount: 'weld',
    spindle: { joint: 'hinge', seat: ({ size: s }) => s! * 0.4 },
    control: { label: 'Ángulo', unit: '°', default: 0, min: -90, max: 90, step: 5 },
    servo: ({ torque }) => ({ torque: torque! }),
  },
  {
    type: 'motor.combustion',
    name: 'Motor de gasolina',
    keywords: 'combustion explosion gasolina combustible termico coche cilindro',
    category: 'motors',
    params: [
      length('size', 'Tamaño', 0.5, [0, 1, 2]),
      { ...quantity('speed', 'Velocidad máxima', 'rpm', 300, [1, 10_000]), ceiling: 30_000 },
      { ...quantity('torque', 'Par máximo', 'N·m', 500, [0.01, 100_000]), ceiling: 1_000_000 },
      quantity('tank', 'Depósito', 'L', 1, [0.01, 1000]),
      quantity('fuel', 'Gasolina al empezar', 'L', 1, [0, 1000]),
    ],
    defaultMaterial: 'steel',
    shapes: ({ size: s }) => {
      const across = quatFromEuler(0, 0, Math.PI / 2);
      const side = (radius: number, height: number, x: number, y: number, z = 0): PlacedShape => ({
        shape: { kind: 'cylinder', radius: radius * s!, height: height * s! },
        position: [x * s!, y * s!, z * s!],
        rotation: across,
      });
      return [
        at({ kind: 'box', width: s! * 0.8, height: s! * 0.08, depth: s! * 0.6 }, [
          0,
          s! * -0.46,
          0,
        ]),
        cylinder(s! * 0.24, s! * 0.62, s! * -0.12),
        // El cilindro, tumbado, con sus aletas y la culata.
        side(0.13, 0.42, 0.3, -0.12),
        ...[0.27, 0.33, 0.39, 0.45].map((x) => side(0.18, 0.025, x, -0.12)),
        side(0.15, 0.06, 0.52, -0.12),
        // Depósito a un lado y tubo de escape al otro.
        at({ kind: 'box', width: s! * 0.18, height: s! * 0.34, depth: s! * 0.44 }, [
          s! * -0.36,
          0,
          0,
        ]),
        // El escape no llega a la altura de lo que se monte en el eje.
        cylinderAt(s! * 0.045, s! * 0.3, [s! * 0.44, s! * 0.04, s! * 0.18]),
        cylinder(s! * 0.07, s! * 0.05, s! * 0.215),
        cylinder(engineShaft(s!).radius, s! * 0.31, s! * 0.345),
      ];
    },
    mount: 'weld',
    spindle: { joint: 'hinge', seat: ({ size: s }) => s! * 0.25 },
    control: { label: 'Acelerador', unit: '%', default: 50, min: 0, max: 100, step: 5 },
    engineLook: ({ size: s }) => ({
      exhaust: [s! * 0.44, s! * 0.2, s! * 0.18],
      shaft: engineShaft(s!),
    }),
    engine: ({ speed, torque }) => ({
      speed: (speed! * 2 * Math.PI) / 60,
      torque: torque!,
    }),
    fuel: ({ size: s, tank, fuel }) => ({
      // Los que se guardaron antes de tener tamaño de depósito pueden traer más.
      capacity: Math.max(tank!, fuel!),
      fill: fuel!,
      mouths: [
        {
          ...terminal('fuel', 'Depósito', [s! * -0.455, s! * -0.12, s! * -0.12], s! * 0.035),
          direction: [-1, 0, 0],
        },
      ],
      gauge: {
        position: [s! * -0.452, 0, s! * 0.07],
        yaw: -Math.PI / 2,
        width: s! * 0.07,
        height: s! * 0.28,
      },
    }),
  },
  {
    type: 'motor.cutaway',
    name: 'Motor por dentro',
    keywords:
      'gasolina piston biela cigueñal valvula cuatro tiempos transparente explosion didactico',
    category: 'motors',
    params: [
      length('size', 'Tamaño', 0.8, [0, 1, 2]),
      quantity('speed', 'Velocidad máxima', 'rpm', 40, [1, 10_000]),
      quantity('torque', 'Par máximo', 'N·m', 100, [0.01, 100_000]),
      quantity('tank', 'Depósito', 'L', 1, [0.01, 1000]),
      quantity('fuel', 'Gasolina al empezar', 'L', 1, [0, 1000]),
    ],
    defaultMaterial: 'acrylic',
    shapes: ({ size: s }) => {
      const across = quatFromEuler(0, 0, Math.PI / 2);
      const { bore, head } = strokesOf(s!);
      const pipe = (z: number, height: number) =>
        at({ kind: 'tube', radius: s! * 0.045, innerRadius: s! * 0.035, height }, [
          head + s! * 0.05,
          bore + height / 2,
          z,
        ]);
      return [
        at({ kind: 'box', width: s! * 1.15, height: s! * 0.04, depth: s! * 0.5 }, [
          s! * 0.12,
          s! * -0.2,
          0,
        ]),
        // Cárter abierto por los lados, para que se vea el cigüeñal.
        at({ kind: 'tube', radius: s! * 0.21, innerRadius: s! * 0.195, height: s! * 0.34 }, [
          0,
          s! * -0.01,
          0,
        ]),
        {
          shape: { kind: 'tube', radius: bore * 1.12, innerRadius: bore, height: s! * 0.3 },
          position: [head - s! * 0.15, 0, 0],
          rotation: across,
        },
        {
          shape: { kind: 'cylinder', radius: bore * 1.12, height: s! * 0.02 },
          position: [head + s! * 0.012, 0, 0],
          rotation: across,
        },
        pipe(bore * -0.45, s! * 0.08),
        pipe(bore * 0.45, s! * 0.08),
        at({ kind: 'box', width: s! * 0.14, height: s! * 0.3, depth: s! * 0.36 }, [
          s! * -0.33,
          s! * -0.03,
          0,
        ]),
        cylinder(engineShaft(s!).radius * 0.8, s! * 0.4, s! * 0.05),
      ];
    },
    mount: 'weld',
    spindle: { joint: 'hinge', seat: ({ size: s }) => s! * 0.2 },
    control: { label: 'Acelerador', unit: '%', default: 50, min: 0, max: 100, step: 5 },
    strokes: ({ size: s }) => strokesOf(s!),
    engineLook: ({ size: s }) => {
      const { bore, head } = strokesOf(s!);
      return {
        exhaust: [head + s! * 0.05, bore + s! * 0.1, bore * 0.45],
        shaft: { radius: engineShaft(s!).radius * 0.8, bottom: s! * 0.15, top: s! * 0.25 },
      };
    },
    engine: ({ speed, torque }) => ({
      speed: (speed! * 2 * Math.PI) / 60,
      torque: torque!,
    }),
    fuel: ({ size: s, tank, fuel }) => ({
      capacity: Math.max(tank!, fuel!),
      fill: fuel!,
      mouths: [
        {
          ...terminal('fuel', 'Depósito', [s! * -0.405, s! * -0.12, s! * -0.1], s! * 0.025),
          direction: [-1, 0, 0],
        },
      ],
      gauge: {
        position: [s! * -0.402, s! * -0.02, s! * 0.06],
        yaw: -Math.PI / 2,
        width: s! * 0.06,
        height: s! * 0.24,
      },
    }),
  },
  {
    type: 'vehicle.kart',
    name: 'Coche',
    keywords: 'kart vehiculo conducir ruedas volante chasis automovil',
    category: 'motors',
    params: [
      length('size', 'Tamaño', 2.2, [0, 1, 2]),
      choice('crumple', 'Morro', ['Corto', 'Largo, se aplasta más', 'Rígido']),
    ],
    defaultMaterial: 'aluminium',
    shapes: ({ size: s, crumple }) => kartShapes(s!, crumple === LONG),
    vehicle: ({ size: s, crumple }) => ({
      wheels: kartWheels(s!),
      seat: [0, s! * 0.25, s! * 0.06],
      deck: kartDeck(s!),
      // Sobre los largueros, a los lados del respaldo.
      roof: [0, s! * -0.1175, s! * 0.1],
      ...(crumple !== RIGID && { crumple: kartCrumple(s!, crumple === LONG) }),
    }),
  },
  {
    type: 'motor.rocket',
    name: 'Cohete',
    keywords: 'propulsor turbo reactor espacio volar despegar nave misil',
    category: 'motors',
    params: [
      length('height', 'Largo', 0.7, [1]),
      radius(0.07),
      { ...quantity('thrust', 'Empuje', 'N', 1500, [1, 100_000]), ceiling: 1_000_000 },
      { ...quantity('propellant', 'Combustible', 'kg', 4, [0.01, 1000]), ceiling: 10_000 },
    ],
    defaultMaterial: 'aluminium',
    shapes: ({ height: h, radius: r }) => {
      const [nose, nozzle] = [h! * 0.22, h! * 0.1];
      const body = h! - nose - nozzle;
      const middle = h! / 2 - nose - body / 2;
      const fin = { width: r! * 0.45, height: h! * 0.2 };
      return [
        at({ kind: 'tube', radius: r!, innerRadius: r! * 0.9, height: body }, [0, middle, 0]),
        at({ kind: 'cone', radius: r!, height: nose }, [0, (h! - nose) / 2, 0]),
        at({ kind: 'cone', radius: r! * 0.75, height: nozzle * 2 }, [0, -h! / 2 + nozzle, 0]),
        ...[0, 1, 2, 3].map((i) => {
          const angle = (i * Math.PI) / 2;
          const out = r! + fin.width / 2;
          return at(
            { kind: 'box', width: fin.width, height: fin.height, depth: r! * 0.08 },
            [Math.cos(angle) * out, middle - (body - fin.height) / 2, -Math.sin(angle) * out],
            angle,
          );
        }),
      ];
    },
    mount: 'weld',
    control: { label: 'Empuje', unit: '%', default: 100, min: 0, max: 100, step: 5 },
    rocket: ({ height: h, radius: r, thrust, propellant }) => ({
      thrust: thrust!,
      propellant: propellant!,
      length: h! * 0.68,
      nozzle: -h! / 2,
      radius: r! * 0.75,
    }),
  },
  {
    type: 'motor.jet',
    name: 'Motor a reacción',
    keywords: 'reactor turborreactor turbina avion jet queroseno propulsor volar',
    category: 'motors',
    params: [
      length('height', 'Largo', 1.3, [1]),
      radius(0.17),
      { ...quantity('thrust', 'Empuje', 'N', 3000, [1, 200_000]), ceiling: 1_000_000 },
      { ...quantity('propellant', 'Queroseno', 'kg', 20, [0.01, 1000]), ceiling: 10_000 },
    ],
    defaultMaterial: 'aluminium',
    // Pesa por lo que empuja: unas cinco veces menos.
    mass: ({ thrust }) => 5 + thrust! / 50,
    shapes: ({ height: h, radius: r }) => [
      // Carcasa abierta por delante, cierre donde va el ventilador, morro y tobera.
      at({ kind: 'tube', radius: r!, innerRadius: r! * 0.88, height: h! * 0.72 }, [
        0,
        h! * 0.14,
        0,
      ]),
      at({ kind: 'cylinder', radius: r! * 0.89, height: h! * 0.5 }, [0, h! * 0.03, 0]),
      at({ kind: 'cone', radius: r! * 0.28, height: h! * 0.14 }, [0, h! * 0.35, 0]),
      at({ kind: 'cone', radius: r! * 0.78, height: h! * 0.6 }, [0, h! * -0.2, 0]),
    ],
    mount: 'weld',
    control: { label: 'Gas', unit: '%', default: 100, min: 0, max: 100, step: 5 },
    rocket: ({ height: h, radius: r, thrust, propellant }) => ({
      thrust: thrust!,
      propellant: propellant!,
      length: h! * 0.6,
      nozzle: h! * -0.5,
      radius: r! * 0.78,
      fan: { at: h! * 0.3, radius: r! * 0.86 },
    }),
  },
  {
    type: 'motor.propeller',
    name: 'Motor de hélice',
    keywords: 'avion helicoptero volar aire ventilador propulsor ultraligero paramotor gasolina',
    category: 'motors',
    params: [
      length('radius', 'Radio de la hélice', 0.8, [0, 1], true),
      { ...quantity('power', 'Potencia', 'kW', 80, [0.1, 2000]), ceiling: 20_000 },
      choice('sense', 'Gira', ['A derechas', 'A izquierdas']),
      quantity('tank', 'Depósito', 'L', 5, [0.01, 1000]),
      quantity('fuel', 'Gasolina al empezar', 'L', 5, [0, 1000]),
    ],
    defaultMaterial: 'aluminium',
    shapes: propellerShapes,
    mount: 'weld',
    control: { label: 'Acelerador', unit: '%', default: 100, min: 0, max: 100, step: 5 },
    engine: ({ radius: r, power }) => {
      const speed = ratedSpin(power! * 1000, r!);
      // A su giro máximo, un motor de gasolina ya no da todo su par.
      return { speed, torque: (power! * 1000 * 1.35) / speed };
    },
    propeller: ({ radius: r, sense }) => ({
      radius: r!,
      at: propellerAt(r!),
      sense: sense === 1 ? -1 : 1,
    }),
    fuel: ({ radius: r, tank, fuel }) => ({
      capacity: Math.max(tank!, fuel!),
      fill: fuel!,
      mouths: [
        {
          ...terminal('fuel', 'Depósito', [r! * 0.175, pylonOf(r!) / 2, 0], r! * 0.025),
          direction: [1, 0, 0],
        },
      ],
      gauge: {
        position: [r! * 0.033, 0, 0],
        yaw: Math.PI / 2,
        width: r! * 0.05,
        height: r! * 0.25,
      },
    }),
  },
  {
    type: 'mechanics.wing',
    name: 'Alas',
    keywords: 'avion volar planeador sustentacion aeroplano ultraligero despegar',
    category: 'mechanics',
    params: [
      length('span', 'Envergadura', 8, [0]),
      length('chord', 'Cuerda', 1.4, [2]),
      length('height', 'Altura', 1.35, [1]),
      choice('ailerons', 'Alerones', ['No lleva', 'Sí']),
    ],
    defaultMaterial: 'foam',
    shapes: wingShapes,
    mount: 'weld',
    wing: ({ span, chord, height, ailerons }) => ({
      span: span!,
      chord: chord!,
      at: [0, height! / 2, 0],
      tilt: WING_TILT,
      ailerons: ailerons === 1,
    }),
  },
  {
    type: 'mechanics.parachute',
    name: 'Paracaídas',
    keywords: 'caer frenar aterrizar tela campana emergencia dragster',
    category: 'mechanics',
    params: [
      length('width', 'Ancho', 0.34, [0]),
      length('height', 'Alto', 0.16, [1]),
      length('depth', 'Fondo', 0.24, [2]),
      { ...length('canopy', 'Radio abierto', 5, []), min: 0.2 },
    ],
    defaultMaterial: 'plastic',
    shapes: ({ width: w, height: h, depth: d }) => [
      at({ kind: 'box', width: w!, height: h! * 0.85, depth: d! }, [0, h! * -0.075, 0]),
      ...[-1, 1].map((side) =>
        at({ kind: 'box', width: w! * 0.1, height: h! * 0.15, depth: d! * 0.9 }, [
          side * w! * 0.3,
          h! * 0.425,
          0,
        ]),
      ),
    ],
    mount: 'weld',
    control: {
      label: 'Paracaídas',
      unit: '',
      default: 0,
      min: 0,
      max: 1,
      step: 1,
      verbs: ['Abrir', 'Recoger'],
    },
    parachute: ({ canopy }) => ({ radius: canopy! }),
  },
  {
    type: 'fuel.can',
    name: 'Bidón de gasolina',
    keywords: 'garrafa deposito combustible repostar surtidor lata',
    category: 'motors',
    params: [
      length('width', 'Ancho', 0.3, [0]),
      length('height', 'Alto', 0.38, [1]),
      length('depth', 'Fondo', 0.18, [2]),
      quantity('fill', 'Lleno al empezar', '%', 100, [0, 100]),
    ],
    defaultMaterial: 'plastic',
    shapes: ({ width: w, height: h, depth: d }) => {
      const wall = Math.min(w!, h!, d!) * 0.03;
      const body = h! * 0.86;
      const y = (body - h!) / 2;
      const panel = (width: number, height: number, depth: number, position: Vec3) =>
        at({ kind: 'box', width, height, depth }, position);
      return [
        ...[-1, 1].map((side) => panel(w!, wall, d!, [0, y + (side * (body - wall)) / 2, 0])),
        ...[-1, 1].map((side) => panel(w!, body, wall, [0, y, (side * (d! - wall)) / 2])),
        ...[-1, 1].map((side) => panel(wall, body, d!, [(side * (w! - wall)) / 2, y, 0])),
        // El asa, con sus dos patas, y el tapón.
        panel(w! * 0.5, h! * 0.04, d! * 0.2, [w! * -0.12, h! * 0.48, 0]),
        ...[-0.35, 0.11].map((x) => panel(w! * 0.04, h! * 0.1, d! * 0.2, [w! * x, h! * 0.41, 0])),
        cylinderAt(Math.min(w!, d!) * 0.13, h! * 0.08, [w! * 0.34, h! * 0.4, 0]),
      ];
    },
    fuel: ({ width: w, height: h, depth: d, fill }) => {
      const capacity = w! * h! * 0.86 * d! * 1000 * 0.9;
      const size = Math.min(w!, h!, d!);
      return {
        capacity,
        fill: (capacity * fill!) / 100,
        mouths: [
          {
            ...terminal('fuel', 'Salida', [w! * 0.505, h! * -0.38, 0], size * 0.09),
            direction: [1, 0, 0],
          },
        ],
        gauge: {
          position: [w! * -0.3, h! * -0.07, d! * 0.502],
          yaw: 0,
          width: w! * 0.12,
          height: h! * 0.7,
        },
      };
    },
  },
  electricMotor({
    type: 'motor.electric',
    name: 'Motor',
    keywords: 'electrico giro potencia accionamiento',
    radius: 0.2,
    height: 0.4,
    speed: 60,
    torque: 1000,
    voltage: 12,
  }),
  // Pequeño y rápido: a más tensión, menos corriente para la misma potencia.
  electricMotor({
    type: 'motor.traction',
    name: 'Motor eléctrico de coche',
    keywords: 'traccion vehiculo kart bateria',
    radius: 0.13,
    height: 0.28,
    speed: 3000,
    torque: 200,
    voltage: 96,
  }),
];
