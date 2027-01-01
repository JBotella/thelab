import { IDENTITY, rotationBetween, type Vec3 } from '@/core/math';
import { createEntity, getPart } from '@/entities/registry';
import type { PartParams } from '@/entities/types';
import { Gun } from '@/systems/apparatus/ballistics';
import type { Apparatus, ModelOf, Surroundings } from '@/systems/apparatus/types';

/** m que recorre la bala en lo que dura la cámara lenta: mucho más que en un banco, para no esperar. */
export const HAND_REACH = 45;
/** s entre dos disparos. */
const RELOADS = 0.14;
const AHEAD: Vec3 = [1, 0, 0];

const modelOf = (params: PartParams): ModelOf<'gun'> => ({
  ...(getPart('ballistics.gun').apparatus!(params) as ModelOf<'gun'>),
  muzzle: [0, 0, 0],
  reach: HAND_REACH,
});

/** El cañón que se lleva en la mano. Las balas son cosa de las mismas cuentas que las del fijo. */
export class HandGun {
  readonly gun: Gun;
  private params: PartParams | null = null;
  private wait = 0;
  private isTriggered = false;

  constructor() {
    const entity = createEntity('ballistics.gun', { name: 'Cañón de mano', anchored: true });
    this.gun = new Gun(entity, modelOf(entity.params));
  }

  /** Lo que se lleva cargado; null, no se lleva. */
  load(params: PartParams | null): void {
    if (params === this.params) return;
    this.params = params;
    if (params) this.gun.model = modelOf(params);
  }

  /** Dónde está la boca, y hacia dónde apunta. */
  aim(from: Vec3, along: Vec3): void {
    const transform = { position: from, rotation: rotationBetween(AHEAD, along) };
    this.gun.entity = { ...this.gun.entity, transform };
  }

  /** Aprieta el gatillo: un disparo. Devuelve si sale. */
  fire(): boolean {
    if (!this.params || this.wait > 0) return false;
    this.wait = RELOADS;
    this.isTriggered = true;
    return true;
  }

  /** Aunque se haya dejado, lo que iba por el aire sigue. */
  step(dt: number, world: Surroundings, others: readonly Apparatus[]): void {
    this.wait = Math.max(0, this.wait - dt);
    const own = this.gun.entity;
    const isPressed = this.isTriggered;
    this.isTriggered = false;
    const around = Object.create(world, {
      poseOf: {
        value: (entity: Parameters<Surroundings['poseOf']>[0]) =>
          entity === own ? own.transform : world.poseOf(entity),
      },
      controlOf: {
        value: (entity: Parameters<Surroundings['controlOf']>[0]) =>
          entity === own ? Number(isPressed) : world.controlOf(entity),
      },
    }) as Surroundings;
    this.gun.step(dt, around, others);
  }
}

export const WORLD_POSE = { position: [0, 0, 0] as Vec3, rotation: IDENTITY } as const;
