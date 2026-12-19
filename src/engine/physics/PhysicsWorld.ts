import RAPIER from '@dimforge/rapier3d-compat';
import type { Transform, Vec3 } from '@/core/math';
import type { PlacedShape, Shape } from '@/core/shapes';
import type { MaterialDefinition } from '@/materials/catalog';
import { CharacterBody, type CharacterOptions } from './CharacterBody';

export type BodyHandle = number;

function colliderFor(shape: Shape): RAPIER.ColliderDesc {
  switch (shape.kind) {
    case 'box':
      return RAPIER.ColliderDesc.cuboid(shape.width / 2, shape.height / 2, shape.depth / 2);
    case 'sphere':
      return RAPIER.ColliderDesc.ball(shape.radius);
    case 'cylinder':
      return RAPIER.ColliderDesc.cylinder(shape.height / 2, shape.radius);
    case 'cone':
      return RAPIER.ColliderDesc.cone(shape.height / 2, shape.radius);
  }
}

/** Única puerta de entrada a Rapier: el resto del juego no conoce el motor de física. */
export class PhysicsWorld {
  private readonly characters = new Set<CharacterBody>();

  private constructor(private readonly world: RAPIER.World) {}

  static async create(gravity: Vec3): Promise<PhysicsWorld> {
    await RAPIER.init();
    return new PhysicsWorld(new RAPIER.World({ x: gravity[0], y: gravity[1], z: gravity[2] }));
  }

  addStaticBody(
    { position: [x, y, z], rotation: [qx, qy, qz, qw] }: Transform,
    shapes: readonly PlacedShape[],
    { density, friction, restitution }: MaterialDefinition['physical'],
  ): BodyHandle {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(x, y, z)
        .setRotation({ x: qx, y: qy, z: qz, w: qw }),
    );
    for (const { shape, position: p, rotation: r } of shapes) {
      this.world.createCollider(
        colliderFor(shape)
          .setTranslation(p[0], p[1], p[2])
          .setRotation({ x: r[0], y: r[1], z: r[2], w: r[3] })
          .setDensity(density)
          .setFriction(friction)
          .setRestitution(restitution),
        body,
      );
    }
    return body.handle;
  }

  removeBody(handle: BodyHandle): void {
    this.world.removeRigidBody(this.world.getRigidBody(handle));
  }

  createCharacter(options: CharacterOptions): CharacterBody {
    const character = new CharacterBody(this.world, options);
    this.characters.add(character);
    return character;
  }

  step(dt: number): void {
    this.world.timestep = dt;
    this.world.step();
  }

  /** Rapier vive en memoria WASM: el recolector de basura no la libera por nosotros. */
  dispose(): void {
    for (const character of this.characters) character.dispose();
    this.characters.clear();
    this.world.free();
  }
}
