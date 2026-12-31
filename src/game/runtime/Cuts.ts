import {
  add,
  compose,
  distance,
  invert,
  rotate,
  scale,
  toLocal,
  ZERO,
  type Transform,
  type Vec3,
} from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import type { BodyHandle, PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import type { DynamicBody } from '@/engine/physics/DynamicBody';
import type { ConnectionRecord } from '@/entities/connections';
import { getEntityShapes } from '@/entities/registry';
import type { EntityId, EntityRecord, WorldDocument } from '@/entities/types';
import { toWorld } from '@/systems/electricity/terminals';
import { getMaterial } from '@/materials/catalog';
import { thermalOf } from '@/materials/thermal';
import {
  bite,
  cellVolume,
  leftIn,
  nearestIn,
  piecesOf,
  shapesOf,
  wholeKerf,
  type Kerf,
} from '@/systems/thermal/kerf';
import type { TorchModel } from '@/systems/thermal/furnace';
import { fusionOf } from './Heat';

/** m de grosor que se pueden llegar a cortar. */
const THICKEST = 0.03;
/** Veces más larga que gruesa que ha de ser: un dado no se corta, se calienta entero. */
const SLENDER = 3;
/** °C a los que corre la varilla de una soldadura; un metal que funde antes no la necesita. */
const BRASS = 900;
/** °C desde los que hay que mirar si una llama corta o suelda: los del metal que funde antes. */
export const BRAZES = 180;
/** °C a los que el hierro arde en un chorro de oxígeno: así se corta, sin llegar a fundirlo. */
const KINDLES = 900;
/** s que sigue ardiendo sin llama, y a cuántos radios prende lo de al lado. */
const SMOULDERS = 1.5;
/** Veces su dardo que una llama se come a los lados, y hasta dónde calienta el borde del corte. */
const KERF = 1.3;
export const RIM = 2.4;
const CATCHES = 2.5;
/** Celdas por debajo de las que un trozo es una gota y no una pieza. */
const CRUMB = 8;
/** m a los que se encuentran dos piezas para poder soldarse. */
const GAP = 0.004;
/** s con el metal fundido en la junta hasta que queda soldada, y m entre dos puntos del cordón. */
const SETS = 0.8;
const STITCH = 0.003;
/** Cuántos puntos de cordón se guardan. */
const BEADS = 400;

/** Una pieza a la que le falta metal. */
export interface Cut {
  /** Lo que queda, sin lo que ya se ha soltado. */
  kerf: Kerf;
  shapes: readonly PlacedShape[];
  /** Cambia cada vez que hay que volver a dibujarla. */
  version: number;
  /** m³ fundidos que aún no llegan a una celda. */
  owed: number;
  stale: boolean;
}

/** Un trozo suelto. Ya no es una pieza: solo cae y choca. */
export interface Offcut {
  readonly from: EntityId;
  readonly materialId: string;
  readonly kerf: Kerf;
  readonly body: DynamicBody;
  /** Cómo estaba girado al soltarse: su cuerpo nace sin girar. */
  readonly turned: Transform;
}

/** Punto de un cordón de soldadura, en el sistema de una pieza. */
export interface Bead {
  readonly on: EntityId;
  readonly at: Vec3;
}

interface Seam {
  readonly a: EntityId;
  readonly b: EntityId;
  /** s que lleva fundida la junta. */
  time: number;
  release: (() => void) | null;
}

/** Donde la llama está fundiendo ahora mismo, en el mundo. */
export interface Sear {
  readonly at: Vec3;
  /** Hacia donde salen las chispas. */
  readonly along: Vec3;
  readonly kind: 'cut' | 'weld';
}

export interface CutScene {
  readonly physics: PhysicsWorld;
  readonly world: WorldDocument;
  readonly poseOf: (entity: EntityRecord) => Transform;
  readonly bodyOf: (id: EntityId) => DynamicBody | null;
  readonly handleOf: (id: EntityId) => BodyHandle | null;
  readonly reshape: (id: EntityId, shapes: readonly PlacedShape[]) => void;
  /** Está en marcha, entera y a la vista. */
  readonly isThere: (id: EntityId) => boolean;
  readonly destroy: (id: EntityId) => void;
  /** Está en marcha; si no, la despierta. */
  readonly wake: (id: EntityId) => boolean;
}

/** Una llama que ya está fundiendo un punto de una pieza. */
export interface Torching {
  readonly entity: EntityRecord;
  /** En el mundo. */
  readonly at: Vec3;
  /** Por donde pasa su centro: al ir por un corte, ahí ya no queda metal. */
  readonly center: Vec3;
  readonly along: Vec3;
  readonly model: TorchModel;
  /** °C del punto donde da. */
  readonly peak: number;
  /** J que han sobrado en este paso para fundir metal. */
  readonly joules: number;
}

const boxOf = (entity: EntityRecord) => {
  const [only, ...more] = getEntityShapes(entity);
  return only?.shape.kind === 'box' && more.length === 0 ? only.shape : null;
};

/** Se funde como una pieza de metal cualquiera, y no es hielo. */
const isMetal = (entity: EntityRecord) =>
  fusionOf(entity) !== null && thermalOf(entity.materialId).starts === undefined;

const touches = ({ a, b }: Pick<Seam, 'a' | 'b'>, id: EntityId) => a === id || b === id;

/** Lo que se ha cortado y soldado con una llama. Al reiniciar, todo vuelve a como se construyó. */
export class Cuts {
  private readonly cuts = new Map<EntityId, Cut>();
  private seams: Seam[] = [];
  private loose: Offcut[] = [];
  private stitches: Bead[] = [];
  private searing: Sear[] = [];
  /** Dónde arde cada pieza de hierro que se está cortando, y s que le quedan. */
  private readonly fronts = new Map<EntityId, { at: Vec3; left: number }>();

  of(id: EntityId): Cut | null {
    return this.cuts.get(id) ?? null;
  }

  /** Le falta metal, o se ha soldado a otra. */
  hasChanged(id: EntityId): boolean {
    return this.cuts.has(id) || this.seams.some((seam) => touches(seam, id));
  }

  get offcuts(): readonly Offcut[] {
    return this.loose;
  }

  get beads(): readonly Bead[] {
    return this.stitches;
  }

  get sears(): readonly Sear[] {
    return this.searing;
  }

  /** Piezas que se han soldado con una llama. */
  areWelded(a: EntityId, b: EntityId): boolean {
    return this.seams.some((seam) => seam.release && touches(seam, a) && touches(seam, b));
  }

  /** Empieza otro paso: lo que se funde se vuelve a decir. */
  begin(dt: number): void {
    this.searing = [];
    for (const [id, front] of this.fronts) if ((front.left -= dt) <= 0) this.fronts.delete(id);
  }

  /** °C a los que está un punto por tener al lado hierro ardiendo; undefined si no lo tiene. */
  frontAt(id: EntityId, at: Vec3, radius: number): number | undefined {
    const front = this.fronts.get(id);
    return front && distance(front.at, at) < radius * CATCHES ? KINDLES : undefined;
  }

  /**
   * Una llama es más ancha que una línea: al pasar por el corte sigue dando en su borde. Devuelve en
   * cuál, en qué punto y a cuántos m de la boquilla, si es antes de `reach`.
   */
  rimAt(from: Vec3, along: Vec3, reach: number, wide: number, scene: CutScene) {
    let best: { id: EntityId; at: Vec3; away: number } | null = null;
    for (const [id, { kerf }] of this.cuts) {
      const entity = scene.world.entities[id];
      if (!entity || !scene.isThere(id)) continue;
      const pose = scene.poseOf(entity);
      const [origin, way] = [toLocal(pose, from), rotate(invert(pose.rotation), along)];
      const thin = kerf.axes[2];
      // Su cara más cercana.
      const face = (Math.sign(origin[thin]) * kerf.sides[2]) / 2;
      const away = (face - origin[thin]) / way[thin];
      if (!(away > 0) || away > Math.min(reach, best?.away ?? Infinity)) continue;
      const rim = nearestIn(kerf, add(origin, scale(way, away)));
      if (rim.away <= wide) best = { id, at: toWorld(pose, rim.at), away };
    }
    return best;
  }

  torch(flame: Torching, dt: number, scene: CutScene): void {
    if (!isMetal(flame.entity)) return;
    const other = this.beside(flame, scene);
    if (other) return this.weld(flame, other, dt, scene);
    const burns = flame.entity.materialId === 'steel' && !flame.model.needsAir;
    const oxygen = burns && flame.peak >= KINDLES ? flame.model.power * dt : 0;
    if (oxygen > 0) {
      const at = toLocal(scene.poseOf(flame.entity), flame.at);
      this.fronts.set(flame.entity.id, { at, left: SMOULDERS });
    }
    if (flame.joules + oxygen > 0) this.cut(flame, flame.joules + oxygen, scene);
  }

  /** La pieza de metal que toca a esta justo donde da la llama. */
  private beside(
    { entity, at, model: { focus, celsius } }: Torching,
    { physics, world, isThere }: CutScene,
  ): EntityRecord | null {
    const reach = Math.max(focus, 0.008);
    for (const other of Object.values(world.entities)) {
      if (other.id === entity.id || !isMetal(other) || !isThere(other.id)) continue;
      if (thermalOf(other.materialId).limit > celsius) continue;
      const near = physics.nearestOn(other.id, at);
      if (near && distance(near, at) > reach) continue;
      if (physics.areTouching(entity.id, other.id, GAP)) return other;
    }
    return null;
  }

  private weld(
    { entity, at, along, peak }: Torching,
    other: EntityRecord,
    dt: number,
    scene: CutScene,
  ) {
    const limits = [entity, other].map(({ materialId }) => thermalOf(materialId).limit);
    if (peak < Math.min(BRASS, ...limits) - 1) return;
    const [a, b] = [entity.id, other.id];
    if (!scene.wake(b)) return;
    let seam = this.seams.find((known) => touches(known, a) && touches(known, b));
    if (!seam) {
      seam = { a, b, time: 0, release: null };
      this.seams.push(seam);
    }
    seam.time += dt;
    this.searing.push({ at, along: [-along[0], -along[1], -along[2]], kind: 'weld' });
    const local = toLocal(scene.poseOf(entity), at);
    const isNew = this.stitches.every((bead) => bead.on !== a || distance(bead.at, local) > STITCH);
    if (isNew && this.stitches.length < BEADS) this.stitches.push({ on: a, at: local });
    if (seam.release || seam.time < SETS) return;
    seam.release = () => {};
    const [first, second] = [scene.handleOf(a), scene.handleOf(b)];
    // Dos piezas fijas, o de un mismo cuerpo, ya van juntas.
    const moves = scene.bodyOf(a) ?? scene.bodyOf(b);
    if (moves && first !== null && second !== null && first !== second)
      seam.release = scene.physics.attach(first, second, at);
  }

  private cut(
    { entity, at, center, along, model }: Torching,
    joules: number,
    scene: CutScene,
  ): void {
    const { id, materialId } = entity;
    const box = boxOf(entity);
    if (!box) return;
    const pose = scene.poseOf(entity);
    const cut: Cut = this.cuts.get(id) ?? {
      kerf: wholeKerf([box.width, box.height, box.depth]),
      shapes: getEntityShapes(entity),
      version: 0,
      owed: 0,
      stale: false,
    };
    const { kerf } = cut;
    if (kerf.sides[2] > THICKEST || kerf.sides[0] < kerf.sides[2] * SLENDER) return;
    const facing = Math.abs(rotate(invert(pose.rotation), along)[kerf.axes[2]]);
    // De canto no la atraviesa.
    if (facing < 0.4) return;
    this.cuts.set(id, cut);
    cut.owed +=
      joules / (getMaterial(materialId).physical.density * thermalOf(materialId).fusion!.latent);
    const size = cellVolume(kerf);
    const cells = Math.floor(cut.owed / size);
    this.searing.push({ at, along, kind: 'cut' });
    if (cells < 1) return;
    const taken = bite(kerf, toLocal(pose, center), model.focus * KERF, cells);
    // Lo que sobra cuando ya no queda metal a su alcance se va por el agujero.
    cut.owed = taken < cells ? 0 : cut.owed - taken * size;
    if (taken > 0) cut.stale = true;
  }

  /** Rehace lo que ha cambiado: sus choques, su dibujo y lo que se haya soltado. */
  settle(scene: CutScene): void {
    for (const [id, cut] of this.cuts) {
      if (!cut.stale) continue;
      cut.stale = false;
      const entity = scene.world.entities[id]!;
      const pieces = piecesOf(cut.kerf);
      const main = this.held(entity, pieces, scene);
      if (!main) {
        scene.destroy(id);
        continue;
      }
      const pose = scene.poseOf(entity);
      const velocity = scene.bodyOf(id)?.velocity ?? ZERO;
      cut.kerf = { ...main, cells: Uint8Array.from(main.cells) };
      cut.shapes = shapesOf(cut.kerf);
      cut.version++;
      scene.reshape(id, cut.shapes);
      for (const piece of pieces) {
        if (piece === main || leftIn(piece) < CRUMB) continue;
        const { physical } = getMaterial(entity.materialId);
        const body = scene.physics.addDynamicBody([
          { transform: pose, shapes: shapesOf(piece), physical },
        ]);
        body.addVelocity(velocity, ZERO);
        const turned = { position: ZERO, rotation: pose.rotation };
        this.loose.push({ from: id, materialId: entity.materialId, kerf: piece, body, turned });
      }
    }
  }

  /** El trozo que sigue siendo la pieza: el que queda unido a algo o, si no, el más grande. */
  private held(entity: EntityRecord, pieces: readonly Kerf[], scene: CutScene): Kerf | null {
    const solid = pieces.filter((piece) => leftIn(piece) >= CRUMB);
    if (solid.length < 2) return solid[0] ?? null;
    const links = Object.values(scene.world.connections).flatMap((link) =>
      anchorOn(entity, link, scene.world),
    );
    const points = [
      ...links,
      ...this.stitches.filter(({ on }) => on === entity.id).map((bead) => bead.at),
    ];
    const votes = solid.map(
      (piece) =>
        points.filter((at) => {
          const own = nearestIn(piece, at).away;
          return solid.every((other) => own <= nearestIn(other, at).away);
        }).length,
    );
    return solid[votes.indexOf(Math.max(...votes))]!;
  }

  /** Lo suelto se mueve con lo demás. */
  step(dt: number, isPaused: (id: EntityId) => boolean): void {
    for (const { body, from } of this.loose) {
      if (isPaused(from)) body.freeze();
      else body.unfreeze();
      body.capture(dt);
    }
  }

  poseOf({ body, turned }: Offcut, alpha: number): Transform {
    return compose(body.poseAt(alpha), turned);
  }

  /** La pieza vuelve a ser la que se construyó. */
  forget(id: EntityId, physics: PhysicsWorld): void {
    this.cuts.delete(id);
    this.fronts.delete(id);
    for (const { from, body } of this.loose) if (from === id) physics.removeBody(body.handle);
    this.loose = this.loose.filter(({ from }) => from !== id);
    for (const seam of this.seams) if (touches(seam, id)) seam.release?.();
    this.seams = this.seams.filter((seam) => !touches(seam, id));
    this.stitches = this.stitches.filter(({ on }) => on !== id);
  }
}

/** Dónde se une a algo una pieza, en su sistema. */
function anchorOn(entity: EntityRecord, link: ConnectionRecord, world: WorldDocument): Vec3[] {
  if (link.a === entity.id) return [link.anchorA];
  const other = world.entities[link.a];
  if (link.b !== entity.id || !other) return [];
  return [toLocal(entity.transform, toWorld(other.transform, link.anchorA))];
}
