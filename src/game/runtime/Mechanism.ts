import {
  compose,
  distance,
  invert,
  rotate,
  subtract,
  type Transform,
  type Vec3,
} from '@/core/math';
import type { DynamicBody } from '@/engine/physics/DynamicBody';
import type { BodyHandle, BodyPart, JointMotor, PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { connectionFrame, type ConnectionRecord } from '@/entities/connections';
import { getEntityShapes, getPart } from '@/entities/registry';
import type { EntityId, EntityRecord } from '@/entities/types';
import { getMaterial } from '@/materials/catalog';
import { buildAssemblies } from '@/systems/mechanics/assemblies';
import { CouplingSolver } from '@/systems/mechanics/CouplingSolver';
import type { MechanismPlan } from '@/systems/mechanics/mechanisms';
import { findCouplings } from '@/systems/mechanics/transmission';

/** Por debajo, una pieza ha salido del laboratorio y deja de simularse. */
const FALL_LIMIT = -30;

interface Member {
  readonly entity: EntityRecord;
  readonly body: DynamicBody;
  /** Colocación respecto al cuerpo del que forma parte. */
  readonly offset: Transform;
}

export interface Motion {
  /** m/s */
  readonly speed: number;
  /** rad/s */
  readonly spin: number;
}

export const describePart = (entity: EntityRecord): BodyPart => ({
  transform: entity.transform,
  shapes: getEntityShapes(entity),
  physical: getMaterial(entity.materialId).physical,
  tag: entity.id,
});

/** Un mecanismo en funcionamiento: sus cuerpos, sus uniones y su transmisión. */
export class Mechanism {
  private readonly handles: BodyHandle[] = [];
  private readonly bodies: DynamicBody[] = [];
  /** Solo las piezas que se pueden mover. */
  private readonly members = new Map<EntityId, Member>();
  private readonly solver: CouplingSolver;
  private frozen = false;

  constructor(
    private readonly physics: PhysicsWorld,
    /** Puede pasar a estar siempre en marcha, o dejar de estarlo, sin rehacerse. */
    public plan: MechanismPlan,
  ) {
    const entities = Object.fromEntries(plan.entities.map((entity) => [entity.id, entity]));
    const connections = Object.fromEntries(plan.connections.map((link) => [link.id, link]));
    const assemblies = buildAssemblies({ entities, connections });
    const couplings = findCouplings({ entities, connections }, assemblies);
    const motorized = plan.entities.some((entity) => getPart(entity.type).drive);

    const bodyOf = new Map<EntityId, { handle: BodyHandle; fixed: boolean }>();
    const byAssembly = assemblies.map(({ entities: pieces, fixed }) => {
      const parts = pieces.map(describePart);
      const body = fixed ? null : physics.addDynamicBody(parts, motorized || couplings.length > 0);
      const handle = body?.handle ?? physics.addStaticBody(parts);
      this.handles.push(handle);
      if (body) this.bodies.push(body);
      for (const entity of pieces) {
        bodyOf.set(entity.id, { handle, fixed });
        if (!body) continue;
        const { position, rotation } = entity.transform;
        const offset = { position: subtract(position, parts[0]!.transform.position), rotation };
        this.members.set(entity.id, { entity, body, offset });
      }
      return body;
    });

    for (const link of plan.connections) {
      const a = bodyOf.get(link.a)!;
      const b = link.b === null ? null : bodyOf.get(link.b)!;
      // Nada que articular: ya son un mismo cuerpo, o ninguno se mueve.
      if (a.handle === b?.handle || (a.fixed && (b?.fixed ?? true))) continue;
      this.addJoint(link, entities, a.handle, b?.handle ?? null);
    }
    this.solver = new CouplingSolver(couplings, (index) => byAssembly[index] ?? null);
  }

  get moving(): boolean {
    return this.bodies.some((body) => body.moving);
  }

  beforeStep(dt: number): void {
    if (!this.frozen) this.solver.beforeStep(dt);
  }

  afterStep(): void {
    for (const body of this.bodies) {
      body.capture();
      if (body.moving && body.height < FALL_LIMIT) body.disable();
    }
    if (!this.frozen) this.solver.afterStep();
  }

  setFrozen(frozen: boolean): void {
    this.frozen = frozen;
    for (const body of this.bodies) {
      if (frozen) body.freeze();
      else body.unfreeze();
    }
  }

  /** null si la pieza está fija. */
  poseOf(id: EntityId, alpha: number): Transform | null {
    const member = this.members.get(id);
    if (!member) return null;
    const { entity, body, offset } = member;
    return body.untouched ? entity.transform : compose(body.poseAt(alpha), offset);
  }

  motionOf(id: EntityId): Motion {
    const body = this.members.get(id)?.body;
    if (!body) return { speed: 0, spin: 0 };
    return { speed: Math.hypot(...body.velocity), spin: Math.hypot(...body.angularVelocity) };
  }

  dispose(): void {
    for (const handle of this.handles) this.physics.removeBody(handle);
  }

  private addJoint(
    link: ConnectionRecord,
    entities: Readonly<Record<EntityId, EntityRecord>>,
    a: BodyHandle,
    b: BodyHandle | null,
  ): void {
    const pieceA = entities[link.a]!;
    const pieceB = link.b === null ? null : entities[link.b]!;
    const { anchor, axis } = connectionFrame(link, pieceA);
    const { params } = link;
    switch (link.kind) {
      case 'hinge':
        this.physics.addJoint({
          kind: 'hinge',
          a,
          b,
          anchor,
          axis,
          motor: motorFor(pieceA, pieceB, axis),
        });
        break;
      case 'slider':
        this.physics.addJoint({ kind: 'slider', a, b, anchor, axis, travel: params.travel! });
        break;
      case 'ball':
        this.physics.addJoint({ kind: 'ball', a, b, anchor });
        break;
      case 'spring': {
        const anchorB = pieceB
          ? compose(pieceB.transform, { position: link.anchorB, rotation: [0, 0, 0, 1] }).position
          : link.anchorB;
        const { stiffness, damping } = params;
        this.physics.addJoint({
          kind: 'spring',
          a,
          b,
          anchor,
          anchorB,
          // En reposo tal como se construyó.
          length: distance(anchor, anchorB),
          stiffness: stiffness!,
          damping: damping!,
        });
        break;
      }
      // La soldadura ya está en los cuerpos, y la correa en CouplingSolver.
      case 'weld':
      case 'belt':
        break;
    }
  }
}

/** Si una de las dos piezas es un motor y la bisagra está en su eje, la impulsa. */
function motorFor(a: EntityRecord, b: EntityRecord | null, axis: Vec3): JointMotor | undefined {
  for (const [motor, sign] of [[b, 1] as const, [a, -1] as const]) {
    const drive = motor && getPart(motor.type).drive?.(motor.params);
    if (!drive) continue;
    // Componente del eje de la bisagra a lo largo del eje del motor, su Y.
    const along = rotate(invert(motor.transform.rotation), axis)[1];
    if (Math.abs(along) < 0.99) continue;
    return { speed: drive.speed * sign * Math.sign(along), torque: drive.torque };
  }
  return undefined;
}
