import RAPIER from '@dimforge/rapier3d-compat';
import type { Vec3 } from '@/core/math';

export interface CharacterOptions {
  /** Posición de los pies. */
  position: Vec3;
  radius: number;
  height: number;
  maxStepHeight: number;
  /** kg; decide cuánto empuja a lo que se encuentra. */
  mass: number;
}

/** Separación con las superficies que Rapier necesita para ser estable. */
const SKIN = 0.02;

/** Cápsula cinemática que se desliza por las paredes y sube escalones. */
export class CharacterBody {
  private readonly body: RAPIER.RigidBody;
  private readonly collider: RAPIER.Collider;
  private readonly controller: RAPIER.KinematicCharacterController;
  private readonly centerHeight: number;

  constructor(
    private readonly world: RAPIER.World,
    { position: [x, y, z], radius, height, maxStepHeight, mass }: CharacterOptions,
  ) {
    this.centerHeight = height / 2 + SKIN;
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y + this.centerHeight, z),
    );
    this.collider = world.createCollider(
      RAPIER.ColliderDesc.capsule(height / 2 - radius, radius),
      this.body,
    );
    this.controller = world.createCharacterController(SKIN);
    this.controller.enableAutostep(maxStepHeight, radius * 0.5, true);
    this.controller.enableSnapToGround(maxStepHeight);
    this.controller.setApplyImpulsesToDynamicBodies(true);
    this.controller.setCharacterMass(mass);
    this.controller.setMaxSlopeClimbAngle(Math.PI / 4);
    this.controller.setMinSlopeSlideAngle(Math.PI / 4);
  }

  get position(): Vec3 {
    const { x, y, z } = this.body.translation();
    return [x, y - this.centerHeight, z];
  }

  /** Solicita un desplazamiento; se hace efectivo en el siguiente paso del mundo. */
  move([x, y, z]: Vec3): { movement: Vec3; grounded: boolean } {
    this.controller.computeColliderMovement(this.collider, { x, y, z });
    const moved = this.controller.computedMovement();
    const from = this.body.translation();
    this.body.setNextKinematicTranslation({
      x: from.x + moved.x,
      y: from.y + moved.y,
      z: from.z + moved.z,
    });
    return {
      movement: [moved.x, moved.y, moved.z],
      grounded: this.controller.computedGrounded(),
    };
  }

  /** Invadido por otro cuerpo, por ejemplo una pieza colocada encima. */
  isBlocked(): boolean {
    const overlap = this.world.intersectionWithShape(
      this.body.translation(),
      this.body.rotation(),
      this.collider.shape,
      undefined,
      undefined,
      this.collider,
    );
    return overlap !== null;
  }

  /** Sin cuerpo no choca con nada, como quien va dentro de un coche. */
  setSolid(solid: boolean): void {
    this.collider.setEnabled(solid);
  }

  teleport([x, y, z]: Vec3): void {
    this.body.setTranslation({ x, y: y + this.centerHeight, z }, true);
  }

  dispose(): void {
    this.world.removeCharacterController(this.controller);
    this.world.removeRigidBody(this.body);
  }
}
