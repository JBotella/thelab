import {
  add,
  cross,
  dampFactor,
  interpolate,
  invert,
  lerp,
  multiply,
  quatAround,
  rotate,
  rotationBetween,
  scale,
  subtract,
  type Transform,
  type Vec3,
} from '@/core/math';
import { profileHeight, radiusAt } from '@/core/shell';
import type { EntityId, EntityRecord, Interior } from '@/entities/types';
import { toWorld } from '@/systems/electricity/terminals';
import type { Portion } from '@/systems/chemistry/Mixture';

const UP: Vec3 = [0, 1, 0];
/** rad que se inclina un recipiente lleno, y uno casi vacío, para que salga lo de dentro. */
const FULL_TILT = 0.95;
const EMPTY_TILT = 1.75;
/** Lo deprisa que la mano llega a donde va (1/s). */
const HASTE = 9;
/** s que tarda en vaciarse un recipiente lleno. */
export const POUR_TIME = 6;

/** Centro de la boca, desde el origen del recipiente. */
export const mouthOf = ({ bottom, profile }: Interior): Vec3 => [
  0,
  bottom + profileHeight(profile),
  0,
];

/** Punto del borde por el que cae el líquido: el de su +X. */
const lipOf = (interior: Interior): Vec3 => [
  radiusAt(interior.profile, profileHeight(interior.profile)),
  mouthOf(interior)[1],
  0,
];

/** Recipiente inclinado hacia `side`, horizontal, con el borde sobre la boca de otro. */
export function pouringPose(interior: Interior, level: number, mouth: Vec3, side: Vec3): Transform {
  const tilt = lerp(EMPTY_TILT, FULL_TILT, level);
  const rotation = multiply(quatAround(cross(UP, side), tilt), rotationBetween([1, 0, 0], side));
  const lip = lipOf(interior);
  const above = add(mouth, scale(UP, lip[0] * 0.6 + 0.01));
  return { position: subtract(above, rotate(rotation, lip)), rotation };
}

/**
 * Recipiente que el jugador lleva en la mano. Su cuerpo sigue donde estaba, así que al dejarlo
 * vuelve a su sitio: lo que se mueve es dónde se ve y de dónde cae lo que vierte.
 */
export class HeldVessel {
  readonly lip: Vec3;
  /** Recipiente en el que se vierte mientras se mantiene la tecla. */
  target: EntityId | null = null;
  /** Punto sobre el que se derrama, si no se vierte en otro. */
  spot: Vec3 | null = null;
  /** Lo que ha salido en el último paso. */
  poured: Portion | null = null;

  constructor(
    readonly entity: EntityRecord,
    readonly interior: Interior,
    public pose: Transform,
  ) {
    this.lip = lipOf(interior);
  }

  /** Va hacia donde tiene que estar. */
  approach(goal: Transform, dt: number): void {
    this.pose = interpolate(this.pose, goal, dampFactor(HASTE, dt));
  }

  /**
   * Se inclina sobre una boca de radio `mouth`. Devuelve si ya cae dentro: desde entonces el borde
   * no se mueve de su sitio, aunque el recipiente se siga inclinando.
   */
  lean(goal: Transform, mouth: number, dt: number): boolean {
    this.approach(goal, dt);
    const { rotation, position } = this.pose;
    const away = subtract(toWorld(goal, this.lip), toWorld(this.pose, this.lip));
    const aligned = Math.abs(rotation.reduce((sum, n, i) => sum + n * goal.rotation[i]!, 0));
    if (aligned < 0.99 || Math.hypot(...away) > mouth * 0.5) return false;
    this.pose = { rotation, position: add(position, away) };
    return true;
  }

  /** Cuánto sube la superficie del líquido por cada metro hacia el borde, visto desde el vaso. */
  get slope(): number {
    const up = rotate(invert(this.pose.rotation), UP);
    return up[1] > 0.05 ? -up[0] / up[1] : 20;
  }
}
