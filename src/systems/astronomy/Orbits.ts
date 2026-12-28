import { add, cross, distance, dot, scale, subtract, ZERO, type Vec3 } from '@/core/math';

/** N·m²/kg² */
export const G = 6.6743e-11;
export const DAY = 86_400;
export const YEAR = 365.25 * DAY;
/** m */
export const AU = 1.495978707e11;

/** Un astro. En kg, m y m/s, con el eje Y perpendicular al plano de las órbitas. */
export interface CelestialBody {
  readonly id: string;
  readonly mass: number;
  /** De verdad, no el que se dibuja: por debajo, chocan. */
  readonly radius: number;
  position: Vec3;
  velocity: Vec3;
}

/** Alrededor de qué gira un astro: el que manda ahí, con lo pesado que gire muy cerca de él. */
export interface Center {
  readonly leader: CelestialBody;
  readonly mass: number;
  readonly position: Vec3;
  readonly velocity: Vec3;
}

/** Órbita que seguiría si solo existieran él y su centro. */
export interface Orbit {
  /** m y m/s, respecto a su centro. */
  readonly distance: number;
  readonly speed: number;
  /** 0 es un círculo; a partir de 1 no vuelve. */
  readonly eccentricity: number;
  /** m, y s de una vuelta; null si se escapa. */
  readonly semiMajor: number | null;
  readonly period: number | null;
  readonly nearest: number;
  readonly farthest: number | null;
}

/** Parte de lo que tarda en girar un radián la pareja más rápida que dura cada paso. */
const FINENESS = 0.02;
/** Pasos en los que se reparte, como mucho, cada avance: con más, el juego iría a tirones. */
const MAX_STEPS = 500;
/** Parte de la masa del que manda a partir de la que un acompañante cuenta en el centro. */
const COMPANION = 0.01;

const byMass = (a: CelestialBody, b: CelestialBody) => b.mass - a.mass;

/**
 * El centro de cada astro. Uno más pesado manda en los que tiene cerca si su gravedad puede más que
 * la marea del suyo: su esfera de Hill. Los demás giran alrededor del más pesado de todos.
 */
export function centersOf(bodies: readonly CelestialBody[]): Map<string, Center> {
  const sorted = [...bodies].sort(byMass);
  const centers = new Map<string, Center>();
  const hill = new Map<string, number>();
  sorted.forEach((body, index) => {
    if (index === 0) return void hill.set(body.id, Infinity);
    const heavier = sorted.slice(0, index);
    const near = heavier.filter(
      (other) => distance(body.position, other.position) < hill.get(other.id)!,
    );
    // De los que lo tienen a su alcance, el que lo tiene más pequeño: la Tierra antes que el Sol.
    const leader = near.reduce((a, b) => (hill.get(b.id)! < hill.get(a.id)! ? b : a));
    const reach = distance(body.position, leader.position);
    const inner = heavier.filter(
      (other) =>
        other !== leader &&
        centers.get(other.id)?.leader === leader &&
        other.mass > leader.mass * COMPANION &&
        distance(other.position, leader.position) < reach / 2,
    );
    const group = [leader, ...inner];
    const mass = group.reduce((sum, other) => sum + other.mass, 0);
    const mean = (of: (other: CelestialBody) => Vec3) =>
      group.reduce<Vec3>((sum, other) => add(sum, scale(of(other), other.mass / mass)), ZERO);
    centers.set(body.id, {
      leader,
      mass,
      position: mean(({ position }) => position),
      velocity: mean(({ velocity }) => velocity),
    });
    hill.set(body.id, reach * Math.cbrt(body.mass / (3 * leader.mass)));
  });
  return centers;
}

/** m/s para dar vueltas en círculo a esa distancia. */
export const circularSpeed = (mass: number, reach: number) => Math.sqrt((G * mass) / reach);

export function orbitOf(body: CelestialBody, center: Center): Orbit {
  const mu = G * (center.mass + body.mass);
  const r = subtract(body.position, center.position);
  const v = subtract(body.velocity, center.velocity);
  const [reach, speed] = [Math.hypot(...r), Math.hypot(...v)];
  const energy = speed ** 2 / 2 - mu / reach;
  const spin = Math.hypot(...cross(r, v));
  const eccentricity = Math.sqrt(Math.max(0, 1 + (2 * energy * spin ** 2) / mu ** 2));
  const semiMajor = energy < 0 ? -mu / (2 * energy) : null;
  return {
    distance: reach,
    speed,
    eccentricity,
    semiMajor,
    period: semiMajor && 2 * Math.PI * Math.sqrt(semiMajor ** 3 / mu),
    nearest: spin ** 2 / (mu * (1 + eccentricity)),
    farthest: semiMajor && semiMajor * (1 + eccentricity),
  };
}

/** Cómo empieza cada astro: parte de la velocidad de un círculo, y rad que se inclina su órbita. */
export interface Launch {
  readonly share: number;
  readonly tilt: number;
}

/**
 * Da a cada astro su velocidad alrededor de su centro, en sentido antihorario visto desde arriba. Al
 * conjunto se le quita la suya: si no, se iría de la mesa poco a poco.
 */
export function launch(bodies: readonly CelestialBody[], launchOf: (id: string) => Launch): void {
  for (const body of [...bodies].sort(byMass)) {
    // Los más pesados ya tienen la suya: se cuenta sobre ella.
    const center = centersOf(bodies).get(body.id);
    if (!center) continue;
    const out = subtract(body.position, center.position);
    const reach = Math.hypot(...out);
    if (reach === 0) continue;
    const { share, tilt } = launchOf(body.id);
    const level = scale(cross([0, 1, 0], out), 1 / reach);
    const speed = share * circularSpeed(center.mass + body.mass, reach);
    const along = add(scale(level, Math.cos(tilt)), [0, Math.sin(tilt), 0]);
    body.velocity = add(center.velocity, scale(along, speed));
  }
  const mass = bodies.reduce((sum, body) => sum + body.mass, 0);
  const drift = bodies.reduce<Vec3>(
    (sum, { velocity, mass: own }) => add(sum, scale(velocity, own / mass)),
    ZERO,
  );
  for (const body of bodies) body.velocity = subtract(body.velocity, drift);
}

/** Astros que se atraen todos entre sí. */
export class Orbits {
  bodies: CelestialBody[];
  /** Los que han chocado, y con qué. */
  readonly absorbed = new Map<string, string>();

  constructor(bodies: readonly CelestialBody[]) {
    this.bodies = bodies.map((body) => ({ ...body }));
  }

  /** Avanza `seconds`, o lo que dé tiempo a calcular bien: devuelve los s que han pasado. */
  advance(seconds: number): number {
    let left = seconds;
    for (let i = 0; i < MAX_STEPS && left > 0; i++) {
      const dt = Math.min(left, this.finest);
      this.step(dt);
      left -= dt;
      this.collide();
    }
    return seconds - left;
  }

  get energy(): number {
    let total = 0;
    this.bodies.forEach((a, i) => {
      total += (a.mass * dot(a.velocity, a.velocity)) / 2;
      for (const b of this.bodies.slice(i + 1)) {
        total -= (G * a.mass * b.mass) / distance(a.position, b.position);
      }
    });
    return total;
  }

  /** s del siguiente paso: los marca la pareja que gira más deprisa. */
  private get finest(): number {
    let least = Infinity;
    const { bodies } = this;
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i]!;
      const [x, y, z] = a.position;
      for (let j = i + 1; j < bodies.length; j++) {
        const { position, mass } = bodies[j]!;
        const square = (position[0] - x) ** 2 + (position[1] - y) ** 2 + (position[2] - z) ** 2;
        least = Math.min(least, (square * Math.sqrt(square)) / (G * (a.mass + mass)));
      }
    }
    return FINENESS * Math.sqrt(least);
  }

  /** Salto de rana: no gana ni pierde energía vuelta tras vuelta, así que las órbitas no se abren. */
  private step(dt: number): void {
    this.kick(dt / 2);
    for (const body of this.bodies) body.position = add(body.position, scale(body.velocity, dt));
    this.kick(dt / 2);
  }

  /** Sin crear vectores: se llama cientos de veces en cada fotograma. */
  private kick(dt: number): void {
    const { bodies } = this;
    const pushes = new Float64Array(bodies.length * 3);
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i]!;
      const [x, y, z] = a.position;
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j]!;
        const [dx, dy, dz] = [b.position[0] - x, b.position[1] - y, b.position[2] - z];
        const square = dx * dx + dy * dy + dz * dz;
        const pull = (G * dt) / (square * Math.sqrt(square));
        pushes[i * 3]! += dx * pull * b.mass;
        pushes[i * 3 + 1]! += dy * pull * b.mass;
        pushes[i * 3 + 2]! += dz * pull * b.mass;
        pushes[j * 3]! -= dx * pull * a.mass;
        pushes[j * 3 + 1]! -= dy * pull * a.mass;
        pushes[j * 3 + 2]! -= dz * pull * a.mass;
      }
    }
    bodies.forEach((body, i) => {
      const [x, y, z] = body.velocity;
      body.velocity = [x + pushes[i * 3]!, y + pushes[i * 3 + 1]!, z + pushes[i * 3 + 2]!];
    });
  }

  private get touching(): boolean {
    const { bodies } = this;
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const [a, b] = [bodies[i]!, bodies[j]!];
        if (distance(a.position, b.position) <= a.radius + b.radius) return true;
      }
    }
    return false;
  }

  /** El pesado se queda con la masa y el empuje del otro. */
  private collide(): void {
    if (!this.touching) return;
    const sorted = [...this.bodies].sort(byMass);
    for (const [i, big] of sorted.entries()) {
      for (const small of sorted.slice(i + 1)) {
        if (distance(big.position, small.position) > big.radius + small.radius) continue;
        const mass = big.mass + small.mass;
        const mean = (a: Vec3, b: Vec3) =>
          add(scale(a, big.mass / mass), scale(b, small.mass / mass));
        const merged = {
          ...big,
          mass,
          position: mean(big.position, small.position),
          velocity: mean(big.velocity, small.velocity),
        };
        this.absorbed.set(small.id, big.id);
        this.bodies = this.bodies.flatMap((body) => {
          if (body.id === small.id) return [];
          return body.id === big.id ? [merged] : [body];
        });
        return;
      }
    }
  }
}
