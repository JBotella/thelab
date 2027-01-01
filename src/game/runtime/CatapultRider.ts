import { add, scale, subtract, ZERO, type Vec3 } from '@/core/math';
import { Parachute, type ParachuteReading } from '@/systems/flight/Parachute';

/** m de radio del paracaídas: con 80 kg, baja a menos de 5 m/s. */
export const CANOPY = 3.5;
/** m² de cara al aire por su coeficiente, de alguien dando vueltas. */
const TUMBLES = 0.7;
/** m de los pies al centro del cuerpo, y de este a la espalda. */
const MIDDLE = 0.9;
const HALF = 0.3;
/** s con los que se promedia lo que aprieta la honda: un pico de un instante no se nota. */
const FELT = 0.05;
const EARTH = 9.81;

export interface RiderScene {
  gravityOf(): Vec3;
  /** kg/m³, y m/s del viento. */
  airOf(): number;
  windAt(point: Vec3): Vec3;
  /** m hasta lo primero que hay hacia ahí, o null. */
  reach(from: Vec3, way: Vec3, most: number): number | null;
}

/** Quien se lanza a sí mismo con la catapulta: va en la honda, vuela y cae, con paracaídas o sin él. */
export class CatapultRider {
  private before: Vec3;
  velocity: Vec3 = ZERO;
  isFlying = false;
  isOpen = false;
  /** g que ha llegado a sentir en la honda. */
  peak = 1;
  private felt: Vec3 = ZERO;
  /** m/s con los que ha dado en el suelo; null si aún no. */
  landing: number | null = null;
  private readonly parachute = new Parachute(CANOPY);

  constructor(
    /** Donde tiene los pies. */
    public feet: Vec3,
    private readonly mass: number,
  ) {
    this.before = feet;
  }

  feetAt(alpha: number): Vec3 {
    return add(this.before, scale(subtract(this.feet, this.before), alpha));
  }

  get canopy(): ParachuteReading {
    return this.parachute.reading;
  }

  /** La honda lo lleva hasta ahí. */
  carry(dt: number, feet: Vec3, velocity: Vec3, gravity: Vec3): void {
    const pull = subtract(scale(subtract(velocity, this.velocity), 1 / dt), gravity);
    this.felt = add(this.felt, scale(subtract(pull, this.felt), Math.min(1, dt / FELT)));
    this.peak = Math.max(this.peak, Math.hypot(...this.felt) / EARTH);
    this.before = this.feet;
    this.feet = feet;
    this.velocity = velocity;
  }

  open(): void {
    if (this.isFlying) this.isOpen = true;
  }

  /** Un paso en el aire. Devuelve si ha llegado al suelo, o ha dado en algo. */
  fly(dt: number, scene: RiderScene): boolean {
    this.before = this.feet;
    const air = scene.airOf();
    const through = subtract(this.velocity, scene.windAt(this.feet));
    const pace = Math.hypot(...through);
    const drag = (0.5 * air * TUMBLES * pace) / this.mass;
    const own = scale(through, -drag / (1 + drag * dt));
    const pulled = scale(
      this.parachute.step(dt, this.isOpen, through, air, 1 / this.mass),
      1 / this.mass,
    );
    this.velocity = add(this.velocity, scale(add(scene.gravityOf(), add(own, pulled)), dt));
    const speed = Math.hypot(...this.velocity);
    const center = add(this.feet, [0, MIDDLE, 0]);
    const floor = scene.reach(center, [0, -1, 0], MIDDLE + Math.max(0, -this.velocity[1]) * dt);
    const wall =
      speed > 0.1 ? scene.reach(center, scale(this.velocity, 1 / speed), speed * dt + HALF) : null;
    if (floor !== null && this.velocity[1] <= 0) {
      const moved = add(this.feet, scale(this.velocity, dt));
      this.feet = [moved[0], center[1] - floor, moved[2]];
    } else if (wall === null) {
      this.feet = add(this.feet, scale(this.velocity, dt));
      return false;
    }
    this.landing = speed;
    return true;
  }
}
