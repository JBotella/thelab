import RAPIER from '@dimforge/rapier3d-compat';
import { volumeOf } from '@/core/geometry';
import { add, scale, type Transform, type Vec3 } from '@/core/math';
import type { PlacedShape, Shape } from '@/core/shapes';
import type { MaterialDefinition } from '@/materials/catalog';
import { CharacterBody, type CharacterOptions } from './CharacterBody';
import { DynamicBody } from './DynamicBody';

export type BodyHandle = number;

export interface RayHit {
  readonly point: Vec3;
  readonly normal: Vec3;
  readonly body: BodyHandle;
}

const TUBE_SEGMENTS = 16;
/** Rapier no tiene resistencia a la rodadura: sin esto una bola no se pararía nunca. */
const ANGULAR_DAMPING = 0.15;

function hull(points: readonly number[]): RAPIER.ColliderDesc {
  const description = RAPIER.ColliderDesc.convexHull(new Float32Array(points));
  if (!description) throw new Error('Forma degenerada: no se puede crear su collider');
  return description;
}

/** Un tubo no es convexo: se forma con gajos que sí lo son, y así puede tener masa y moverse. */
function tubeColliders(outer: number, inner: number, height: number): RAPIER.ColliderDesc[] {
  return Array.from({ length: TUBE_SEGMENTS }, (_, i) => {
    const points: number[] = [];
    for (const step of [i, i + 1]) {
      const angle = (step / TUBE_SEGMENTS) * Math.PI * 2;
      for (const radius of [outer, inner]) {
        for (const y of [-height / 2, height / 2]) {
          points.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
        }
      }
    }
    return hull(points);
  });
}

function collidersFor(shape: Shape): RAPIER.ColliderDesc[] {
  switch (shape.kind) {
    case 'box':
      return [RAPIER.ColliderDesc.cuboid(shape.width / 2, shape.height / 2, shape.depth / 2)];
    case 'sphere':
      return [RAPIER.ColliderDesc.ball(shape.radius)];
    case 'cylinder':
      return [RAPIER.ColliderDesc.cylinder(shape.height / 2, shape.radius)];
    case 'cone':
      return [RAPIER.ColliderDesc.cone(shape.height / 2, shape.radius)];
    case 'tube':
      return tubeColliders(shape.radius, shape.innerRadius, shape.height);
    case 'wedge': {
      const [x, y, z] = [shape.width / 2, shape.height / 2, shape.depth / 2];
      return [hull([-x, -y, z, x, -y, z, x, -y, -z, -x, -y, -z, -x, y, -z, x, y, -z])];
    }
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
    transform: Transform,
    shapes: readonly PlacedShape[],
    physical: MaterialDefinition['physical'],
  ): BodyHandle {
    return this.addBody(RAPIER.RigidBodyDesc.fixed(), transform, shapes, physical).handle;
  }

  addDynamicBody(
    transform: Transform,
    shapes: readonly PlacedShape[],
    physical: MaterialDefinition['physical'],
  ): DynamicBody {
    const description = RAPIER.RigidBodyDesc.dynamic()
      .setAngularDamping(ANGULAR_DAMPING)
      // Detecta choques entre pasos: sin esto, algo pequeño y rápido atraviesa una plancha.
      .setCcdEnabled(true);
    const { Fixed: fixed, Dynamic: dynamic } = RAPIER.RigidBodyType;
    const body = this.addBody(description, transform, shapes, physical);
    return new DynamicBody(body, transform, { fixed, dynamic });
  }

  /** Despierta a los cuerpos en reposo, que si no ignorarían el cambio. */
  setGravity([x, y, z]: Vec3): void {
    this.world.gravity = { x, y, z };
    this.world.forEachRigidBody((body) => body.wakeUp());
  }

  private addBody(
    description: RAPIER.RigidBodyDesc,
    { position: [x, y, z], rotation: [qx, qy, qz, qw] }: Transform,
    shapes: readonly PlacedShape[],
    { density, friction, restitution }: MaterialDefinition['physical'],
  ): RAPIER.RigidBody {
    const body = this.world.createRigidBody(
      description.setTranslation(x, y, z).setRotation({ x: qx, y: qy, z: qz, w: qw }),
    );
    for (const { shape, position: p, rotation: r } of shapes) {
      const colliders = collidersFor(shape);
      const mass = (density * volumeOf(shape)) / colliders.length;
      for (const collider of colliders) {
        this.world.createCollider(
          collider
            .setTranslation(p[0], p[1], p[2])
            .setRotation({ x: r[0], y: r[1], z: r[2], w: r[3] })
            .setMass(mass)
            .setFriction(friction)
            .setRestitution(restitution),
          body,
        );
      }
    }
    return body;
  }

  removeBody(handle: BodyHandle): void {
    this.world.removeRigidBody(this.world.getRigidBody(handle));
  }

  createCharacter(options: CharacterOptions): CharacterBody {
    const character = new CharacterBody(this.world, options);
    this.characters.add(character);
    return character;
  }

  /** Primer cuerpo que corta el rayo; ignora a los personajes. `direction` es unitario. */
  castRay(origin: Vec3, direction: Vec3, maxDistance: number): RayHit | null {
    const ray = new RAPIER.Ray(
      { x: origin[0], y: origin[1], z: origin[2] },
      { x: direction[0], y: direction[1], z: direction[2] },
    );
    const hit = this.world.castRayAndGetNormal(
      ray,
      maxDistance,
      true,
      RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC,
    );
    const body = hit?.collider.parent();
    if (!hit || !body) return null;
    const { x, y, z } = hit.normal;
    return {
      point: add(origin, scale(direction, hit.timeOfImpact)),
      normal: [x, y, z],
      body: body.handle,
    };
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
