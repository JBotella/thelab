/** Contorno de un hueco redondo, de abajo arriba: radio a cada altura sobre su fondo. */
export type Profile = readonly (readonly [radius: number, y: number])[];

/** Altura de una pared redonda, con su radio por dentro y por fuera. */
export interface ShellRing {
  readonly y: number;
  readonly inner: number;
  readonly outer: number;
}

const frustum = (a: number, b: number, height: number) =>
  (Math.PI * height * (a * a + a * b + b * b)) / 3;

/** Cada tramo del contorno, de abajo arriba. */
const segments = (profile: Profile) =>
  profile.slice(1).map(([radius, y], i) => {
    const [below, from] = profile[i]!;
    return { below, above: radius, from, to: y };
  });

export const profileHeight = (profile: Profile) => profile.at(-1)![1];

export function radiusAt(profile: Profile, y: number): number {
  const segment = segments(profile).find(({ to }) => y <= to);
  if (!segment) return profile.at(-1)![0];
  const { below, above, from, to } = segment;
  return y <= from || to === from ? below : below + ((above - below) * (y - from)) / (to - from);
}

/** Volumen hasta una altura; sin ella, hasta el borde. */
export function profileVolume(profile: Profile, depth = profileHeight(profile)): number {
  return segments(profile).reduce((sum, { below, from, to }) => {
    const top = Math.min(depth, to);
    return top > from ? sum + frustum(below, radiusAt(profile, top), top - from) : sum;
  }, 0);
}

/** Altura a la que llega el líquido que ocupa una parte del volumen, de 0 a 1. */
export function depthAt(profile: Profile, fraction: number): number {
  if (fraction <= 0) return 0;
  let left = fraction * profileVolume(profile);
  for (const { below, above, from, to } of segments(profile)) {
    const height = to - from;
    const volume = frustum(below, above, height);
    if (left > volume) {
      left -= volume;
      continue;
    }
    const slope = (above - below) / height;
    // Sin pendiente es un cilindro; con ella, el volumen crece con el cubo del radio.
    if (Math.abs(slope) < 1e-9) return from + left / (Math.PI * below * below);
    return from + (Math.cbrt(below ** 3 + (3 * slope * left) / Math.PI) - below) / slope;
  }
  return profileHeight(profile);
}

/** Superficie de lo que hay dentro hasta una altura: fondo, pared y parte de arriba. */
export function profileSurface(profile: Profile, depth: number): number {
  const wall = segments(profile).reduce((sum, { below, from, to }) => {
    const top = Math.min(depth, to);
    if (top <= from) return sum;
    const radius = radiusAt(profile, top);
    return sum + Math.PI * (below + radius) * Math.hypot(top - from, radius - below);
  }, 0);
  return wall + Math.PI * (profile[0]![0] ** 2 + radiusAt(profile, depth) ** 2);
}

export const shellVolume = (rings: readonly ShellRing[]) => {
  const volume = (side: 'inner' | 'outer') =>
    rings
      .slice(1)
      .reduce(
        (sum, ring, i) => sum + frustum(rings[i]![side], ring[side], ring.y - rings[i]!.y),
        0,
      );
  return volume('outer') - volume('inner');
};

/** Pared recta: la de un tubo centrado en el origen. */
export const tubeRings = (tube: {
  readonly radius: number;
  readonly innerRadius: number;
  readonly height: number;
}): ShellRing[] =>
  [-0.5, 0.5].map((side) => ({
    y: side * tube.height,
    inner: tube.innerRadius,
    outer: tube.radius,
  }));
