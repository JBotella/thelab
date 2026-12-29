import { invert, rotate, scale, type Quat, type Vec3 } from '@/core/math';
import type { TurbineModel } from '@/entities/types';

/** Parte de la energía del viento que aprovecha. Como mucho podría ser un 59 %: el límite de Betz. */
const CATCHES = 0.4;
/** Veces la velocidad del viento a la que va la punta de sus palas. */
const TIP = 6;
/** m/s con los que arranca, con los que se frena sola, y con los que vuelve a girar. */
export const STARTS = 2;
const STORM = 20;
const CALM = 17;
/** s que tarda en coger velocidad, y rad/s como mucho a los que se vuelve hacia el viento. */
const INERTIA = 2.5;
const YAWS = 0.6;

export interface TurbineReading {
  /** m/s que le llegan. */
  readonly wind: number;
  /** rad/s de sus palas. */
  readonly spin: number;
  /** El viento es tanto que se ha frenado para no romperse. */
  readonly stormy: boolean;
  /** Todavía se está volviendo hacia el viento. */
  readonly turning: boolean;
}

/** Menor giro que lleva de un ángulo a otro. */
const shortest = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Aerogenerador: su veleta lo pone de cara al viento, y sus palas dan corriente. */
export class Turbine {
  /** rad que ha girado la cabeza alrededor del poste, y las palas en su eje. */
  yaw = 0;
  angle = 0;
  private spin = 0;
  private wind = 0;
  private stormy = false;
  private turning = false;

  constructor(private readonly model: TurbineModel) {}

  /** `wind`: m/s en el mundo; `rotation`: cómo está puesto el poste. Devuelve los W que puede dar. */
  step(dt: number, wind: Vec3, air: number, rotation: Quat): number {
    const { radius, power } = this.model;
    const [x, , z] = rotate(invert(rotation), scale(wind, -1));
    // Lo que va a lo largo del poste no lo aprovecha.
    const flow = Math.hypot(x, z);
    this.wind = Math.hypot(...wind);
    const off = flow > 0.3 && air > 0 ? shortest(Math.atan2(x, z) - this.yaw) : 0;
    this.yaw += Math.sign(off) * Math.min(Math.abs(off) * dt * 2, YAWS * dt);
    this.turning = Math.abs(off) > 0.1;
    this.stormy = flow > (this.stormy ? CALM : STORM);

    const caught = flow * Math.max(0, Math.cos(off));
    const goes = !this.stormy && caught >= STARTS && air > 0;
    const wanted = goes ? (TIP * caught) / radius : 0;
    this.spin += (wanted - this.spin) * Math.min(1, dt / INERTIA);
    this.angle += this.spin * dt;
    if (!goes) return 0;
    const most = 0.5 * air * Math.PI * radius ** 2 * caught ** 3 * CATCHES;
    return Math.min(power, most * Math.min(1, this.spin / wanted) ** 2);
  }

  get reading(): TurbineReading {
    const { wind, spin, stormy, turning } = this;
    return { wind, spin, stormy, turning };
  }
}
