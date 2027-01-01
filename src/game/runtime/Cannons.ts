import { IDENTITY, type Vec3 } from '@/core/math';

import { createEntity, getPart } from '@/entities/registry';
import type { Ammo } from '@/entities/ballistics/data';
import { CANNONS, type CannonKind } from '@/game/level/cannons';
import { Gun } from '@/systems/apparatus/ballistics';
import type { Apparatus, ModelOf, Surroundings } from '@/systems/apparatus/types';
import { BARREL, coilShot, railShot, SLUG, type Launch } from '@/systems/magnetism/launchers';

/** J que se pueden cargar. */
export const ENERGIES = [20e3, 40e3, 80e3, 160e3, 320e3] as const;
/** W con los que se carga el banco. */
const CHARGES = 60e3;
/** s que se ve al proyectil recorrer el cañón: de verdad son milésimas. */
const SHOWS = 0.5;
/** m del diámetro de los dos proyectiles. Si pesan más, son más largos. */
export const CALIBER = 0.018;
/** m que se ve volar al proyectil en lo que dura la cámara lenta. */
const REACH = 9;

/** Lo que ha salido de un disparo. */
export interface CannonResult extends Launch {
  readonly kind: CannonKind;
  readonly energy: number;
  /** Lo que le ha pasado en las dianas; null mientras vuela. */
  readonly end: string | null;
}

const ammoAt = (speed: number, mass: number): Ammo => ({
  ...{ name: 'Proyectil de acero', mass, diameter: CALIBER, speed },
  ...{ nose: 'hard', tumble: 0.9, drag: 0.5, bite: 0.9 },
});

/** Un cañón: el vuelo y las dianas son cosa de las mismas cuentas que las armas del túnel. */
class Barrel {
  private readonly gun: Gun;
  private isPressed = false;
  launch: Launch | null = null;
  /** s desde que se ha descargado el banco en él. */
  age = Infinity;
  private energy = 0;
  private mass = SLUG;

  constructor(readonly kind: CannonKind) {
    const entity = createEntity('ballistics.gun', { name: 'Cañón', anchored: true });
    const at: Vec3 = [CANNONS.to, CANNONS.y, CANNONS.lanes[kind]];
    const made = getPart('ballistics.gun').apparatus!(entity.params) as ModelOf<'gun'>;
    this.gun = new Gun(
      { ...entity, transform: { position: at, rotation: IDENTITY } },
      { ...made, charge: 1, muzzle: [0, 0, 0], reach: REACH },
    );
  }

  fire(energy: number, mass: number): void {
    this.energy = energy;
    this.mass = mass;
    this.launch = this.kind === 'rail' ? railShot(energy, mass) : coilShot(energy, mass);
    this.age = 0;
    this.gun.flight = null;
  }

  /** Aún no ha llegado a las dianas. */
  get isBusy(): boolean {
    return this.age < SHOWS || (this.flight !== null && this.flight.age < 0.75);
  }
  get flight() {
    return this.gun.flight;
  }

  /** m que lleva recorridos dentro; null si no está en él. Se queda donde se para. */
  get inside(): number | null {
    if (!this.launch || this.flight) return null;
    const share = Math.min(1, this.age / SHOWS);
    return (this.launch.speed > 0 ? BARREL : 0.35) * share ** 2;
  }

  step(dt: number, world: Surroundings, others: readonly Apparatus[]): void {
    const { launch, gun } = this;
    if (!launch) return;
    const before = this.age;
    this.age += dt;
    this.isPressed = before < SHOWS && this.age >= SHOWS && launch.speed > 0;
    if (this.isPressed) gun.model = { ...gun.model, round: ammoAt(launch.speed, this.mass) };
    const own = gun.entity;
    const around = Object.create(world, {
      poseOf: {
        value: (entity: Parameters<Surroundings['poseOf']>[0]) =>
          entity === own ? own.transform : world.poseOf(entity),
      },
      controlOf: {
        value: (entity: Parameters<Surroundings['controlOf']>[0]) =>
          entity === own ? Number(this.isPressed) : world.controlOf(entity),
      },
    }) as Surroundings;
    gun.step(dt, around, others);
  }

  get result(): CannonResult | null {
    const { launch, gun, energy, kind } = this;
    if (!launch || this.age < SHOWS) return null;
    const isStuck = launch.speed === 0;
    const end = isStuck ? 'no llega a salir' : this.isBusy ? null : (gun.reading.status ?? null);
    return { ...launch, kind, energy, end };
  }
}

/** Los dos cañones y el banco de condensadores que los alimenta. */
export class Cannons {
  readonly barrels = { rail: new Barrel('rail'), coil: new Barrel('coil') } as const;
  which: CannonKind | 'both' = 'both';
  /** J para cada cañón, y kg del proyectil. */
  energy: number = ENERGIES[2];
  mass = SLUG;
  /** J que tiene ahora el banco. */
  stored = 0;
  isCharging = false;
  /** Disparos hechos. */
  shots = 0;

  /** Los que van a disparar. */
  get chosen(): readonly Barrel[] {
    const { rail, coil } = this.barrels;
    return this.which === 'both' ? [rail, coil] : [this.barrels[this.which]];
  }
  get isBusy(): boolean {
    return this.isCharging || Object.values(this.barrels).some(({ isBusy }) => isBusy);
  }

  charge(): void {
    this.stored = 0;
    this.isCharging = true;
  }

  step(dt: number, world: Surroundings, others: readonly Apparatus[]): void {
    for (const barrel of Object.values(this.barrels)) barrel.step(dt, world, others);
    if (!this.isCharging) return;
    this.stored = Math.min(this.energy, this.stored + CHARGES * dt);
    if (this.stored < this.energy) return;
    this.isCharging = false;
    for (const barrel of this.chosen) barrel.fire(this.energy, this.mass);
    this.stored = 0;
    this.shots++;
  }

  /** El silbido del cargador, que sube con la tensión. */
  get hums() {
    if (!this.isCharging) return [];
    const at: Vec3 = [CANNONS.from - 0.55, CANNONS.y, CANNONS.lanes.coil];
    return [{ at, level: 0.35, pitch: 220 + 520 * Math.sqrt(this.stored / this.energy) }];
  }
}
