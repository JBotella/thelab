import { compose, IDENTITY, type Transform } from '@/core/math';
import { PLANET_LOOKS } from '@/entities/astronomy';
import { createEntity } from '@/entities/registry';
import type { EntityRecord, PartParams } from '@/entities/types';
import { AU } from './Orbits';

/** Un astro al empezar. Los tamaños son partes del radio de la mesa. */
interface Seed {
  readonly part: 'star' | 'planet' | 'moon' | 'comet';
  readonly name: string;
  readonly mass: number;
  readonly size: number;
  /** m hasta el centro de la mesa, y grados alrededor de él, en sentido antihorario. */
  readonly reach?: number;
  readonly angle?: number;
  readonly look?: string;
  readonly speed?: number;
  readonly tilt?: number;
}

export interface PlanetarySystem {
  readonly name: string;
  /** Del centro al borde, en millones de km, y días que pasan en un segundo. */
  readonly span: number;
  readonly rate: number;
  readonly astros: readonly Seed[];
}

/**
 * Un planeta de verdad, en el punto de su órbita más cercano al Sol: ahí va algo más deprisa que en
 * un círculo. `axis`: UA de su semieje mayor; `angle`: hacia dónde queda ese punto.
 */
const planet = (
  name: string,
  mass: number,
  size: number,
  [axis, eccentricity, angle, tilt]: readonly [number, number, number, number],
): Seed => ({
  part: 'planet',
  name,
  mass,
  size,
  look: `Como ${name === 'Tierra' ? 'la Tierra' : name}`,
  reach: axis * (1 - eccentricity) * AU,
  speed: 100 * Math.sqrt(1 + eccentricity),
  angle,
  tilt,
});

const MERCURY = [0.3871, 0.2056, 77, 7] as const;
const VENUS = [0.7233, 0.0068, 131, 3.4] as const;
const EARTH = [1, 0.0167, 103, 0] as const;
const MARS = [1.5237, 0.0934, 336, 1.9] as const;
const KM = 1000;

/** El orden es el de los botones de la sala. */
export const SYSTEMS: readonly PlanetarySystem[] = [
  {
    name: 'Planetas interiores',
    span: 300,
    rate: 20,
    astros: [
      { part: 'star', name: 'Sol', mass: 1, size: 0.07 },
      planet('Mercurio', 0.0553, 0.016, MERCURY),
      planet('Venus', 0.815, 0.026, VENUS),
      planet('Tierra', 1, 0.028, EARTH),
      planet('Marte', 0.1074, 0.021, MARS),
    ],
  },
  {
    name: 'Sistema solar completo',
    span: 5600,
    rate: 1000,
    astros: [
      { part: 'star', name: 'Sol', mass: 1, size: 0.009 },
      planet('Mercurio', 0.0553, 0.0035, MERCURY),
      planet('Venus', 0.815, 0.0045, VENUS),
      planet('Tierra', 1, 0.0045, EARTH),
      planet('Marte', 0.1074, 0.004, MARS),
      planet('Júpiter', 317.8, 0.02, [5.2029, 0.0484, 15, 1.3]),
      planet('Saturno', 95.16, 0.017, [9.537, 0.0539, 92, 2.5]),
      planet('Urano', 14.54, 0.013, [19.189, 0.0473, 171, 0.8]),
      planet('Neptuno', 17.15, 0.013, [30.07, 0.0086, 45, 1.8]),
      // En su punto más lejano, y girando al revés que los planetas.
      {
        part: 'comet',
        name: 'Halley',
        mass: 0.22,
        size: 0.006,
        reach: 17.834 * 1.967 * AU,
        angle: 235,
        speed: 100 * Math.sqrt(1 - 0.967),
        tilt: 162,
      },
    ],
  },
  {
    name: 'La Tierra y la Luna',
    span: 0.5,
    rate: 3,
    astros: [
      { part: 'planet', name: 'Tierra', mass: 1, size: 0.09, look: 'Como la Tierra' },
      {
        part: 'moon',
        name: 'Luna',
        mass: 1,
        size: 0.03,
        reach: 384_400 * KM,
        angle: 90,
        tilt: 5.1,
      },
    ],
  },
  {
    name: 'Júpiter y sus lunas',
    span: 2.2,
    rate: 0.5,
    astros: [
      { part: 'planet', name: 'Júpiter', mass: 317.8, size: 0.1, look: 'Como Júpiter' },
      { part: 'moon', name: 'Ío', mass: 1.216, size: 0.02, reach: 421_800 * KM, angle: 20 },
      { part: 'moon', name: 'Europa', mass: 0.654, size: 0.018, reach: 671_100 * KM, angle: 140 },
      {
        part: 'moon',
        name: 'Ganimedes',
        mass: 2.018,
        size: 0.026,
        reach: 1_070_400 * KM,
        angle: 250,
      },
      {
        part: 'moon',
        name: 'Calisto',
        mass: 1.466,
        size: 0.024,
        reach: 1_882_700 * KM,
        angle: 330,
      },
    ],
  },
  {
    name: 'Estrella doble',
    span: 300,
    rate: 15,
    astros: [
      { part: 'star', name: 'Estrella A', mass: 1, size: 0.07, reach: 0.12 * AU, angle: 180 },
      { part: 'star', name: 'Estrella B', mass: 0.6, size: 0.05, reach: 0.2 * AU, angle: 0 },
      {
        part: 'planet',
        name: 'Planeta',
        mass: 1,
        size: 0.028,
        look: 'Como Venus',
        reach: 1.2 * AU,
        angle: 90,
      },
    ],
  },
];

/** Lo que cambia en la mesa para que quepa el sistema. */
export const tableParamsFor = ({ span, rate }: PlanetarySystem): PartParams => ({ span, rate });

/** Los astros de un sistema, apoyados en una mesa de ese radio y ese alto. */
export function astrosOf(
  system: PlanetarySystem,
  frame: Transform,
  { radius, height }: PartParams,
): EntityRecord[] {
  return system.astros.map(
    ({ part, name, mass, size, reach = 0, angle = 0, look, speed, tilt }) => {
      const own = Math.max(0.005, size * radius!);
      const far = (reach / (system.span * 1e9)) * radius!;
      const turn = (angle * Math.PI) / 180;
      const { position } = compose(frame, {
        position: [far * Math.cos(turn), height! / 2 + own, -far * Math.sin(turn)],
        rotation: IDENTITY,
      });
      const at: PartParams =
        look === undefined ? {} : { look: PLANET_LOOKS.findIndex((one) => one.name === look) };
      const params = {
        mass,
        radius: own,
        ...at,
        ...(speed === undefined ? {} : { speed }),
        ...(tilt === undefined ? {} : { tilt }),
      };
      return createEntity(`astronomy.${part}`, { name, params, transform: { position } });
    },
  );
}
