import { ALONG_X, cylinder, placed } from '../building';
import { length, quantity } from '../params';
import type { PartDefinition } from '../types';

export const GLOBE = {
  type: 'astronomy.globe',
  /** Alto del aro del horizonte, en radios. */
  ring: 0.05,
} as const;
/** Altura del centro de la bola, en radios sobre el centro de la pieza. */
export const GLOBE_CENTER = 0.4;

/** Días desde el año 2000 a mediodía de ese día del año 2026, a esa hora solar. */
export const globeDays = (day: number, hour: number) =>
  Date.UTC(2026, 0, 1) / 86_400_000 - 10_957.5 + (day - 1) + hour / 24;

/** El cielo visto por fuera. El aro es el horizonte: lo que queda por encima es lo que se ve. */
export const globe: PartDefinition = {
  type: GLOBE.type,
  name: 'Esfera celeste',
  keywords: 'globo cielo estrellas constelaciones ecuador ecliptica horizonte latitud estaciones',
  category: 'astronomy',
  params: [
    { ...length('radius', 'Radio', 0.5, [0, 1, 2], true), min: 0.1, max: 2 },
    quantity('latitude', 'Latitud (sur, negativa)', '°', 40, [-90, 90]),
    { ...quantity('day', 'Día del año', '', 172, [1, 365]), integer: true },
  ],
  defaultMaterial: 'plastic-white',
  shapes: ({ radius: r }) => {
    const center = GLOBE_CENTER * r!;
    const ring = { kind: 'tube', radius: r! * 1.2, innerRadius: r! * 1.03 } as const;
    return [
      cylinder(r! * 0.65, r! * 0.08, [0, r! * -1.46, 0]),
      cylinder(r! * 0.07, r! * 0.78, [0, r! * -1.04, 0]),
      placed({ ...ring, height: r! * 0.05 }, [0, center, 0]),
      // El meridiano: por él pasa todo a lo más alto.
      placed(
        { ...ring, radius: r! * 1.08, height: r! * 0.05 },
        [0, center, 0],
        // En el plano norte-sur.
        ALONG_X,
      ),
      placed({ kind: 'sphere', radius: r! * 0.09 }, [0, center, 0]),
    ];
  },
  // Aros y pie de madera, y una bola hueca.
  mass: ({ radius }) => 60 * radius! ** 2,
  control: { label: 'Hora solar', unit: 'h', default: 22, min: 0, max: 24, step: 0.25 },
};
