import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  SphereGeometry,
  Uint16BufferAttribute,
  Vector3,
  type Bone,
} from 'three';
import type { Vec3 } from '@/core/math';
import { sound } from '@/engine/audio/SoundEngine';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { PARTS, toPiece, type Figure } from '@/systems/ballistics/figure';
import type { Gel } from '@/systems/ballistics/gel';

const [HEAD, CHEST, BELLY] = [0, 1, 2];
const webbing = new MeshStandardMaterial({ color: '#23282c', roughness: 0.85, side: 2 });
const shell = new MeshStandardMaterial({ color: '#e4572e', roughness: 0.28, side: 2 });
const cloth = new MeshStandardMaterial({ color: '#e9ebe8', roughness: 0.9 });

/** m de ancho de una banda, y lo que se separa de la piel. */
const WIDE = 0.048;
const OFF = 0.006;

/** Un punto de la piel por delante, a esa altura y ese lado. Sentado, delante es −Z. */
function frontOf(body: Figure, x: number, y: number): Vec3 {
  let z = -0.4;
  while (z < 0.2 && body.skinAt([x, y, z]) > OFF) z += 0.004;
  return [x, y, z];
}

/** Una banda por delante del cuerpo, de un punto a otro. `up`: hacia dónde va su ancho. */
function band(
  body: Figure,
  height: number,
  [from, to]: readonly [readonly [number, number], readonly [number, number]],
  partAt: (y: number) => number,
  store: { positions: number[]; bones: number[]; index: number[] },
): void {
  const steps = 22;
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const long = Math.hypot(dx, dy);
  const [ux, uy] = [(-dy / long) * (WIDE / 2), (dx / long) * (WIDE / 2)];
  const first = store.positions.length / 3;
  for (let i = 0; i <= steps; i++) {
    const [x, y] = [from[0] + (dx * i) / steps, from[1] + (dy * i) / steps];
    // Las dos orillas a la misma altura de piel: la banda va tirante, no se mete en los huecos.
    const z = Math.min(frontOf(body, x + ux, y + uy)[2], frontOf(body, x - ux, y - uy)[2]);
    for (const side of [1, -1]) {
      store.positions.push(...toPiece(body, [x + ux * side, y + uy * side, z], height));
      store.bones.push(partAt(y), 0, 0, 0);
    }
    if (i === 0) continue;
    const at = first + i * 2;
    store.index.push(at - 2, at - 1, at, at - 1, at + 1, at);
  }
}

function skinned({
  positions,
  bones,
  index,
}: {
  positions: number[];
  bones: number[];
  index: number[];
}): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(bones, 4));
  geometry.setAttribute(
    'skinWeight',
    new Float32BufferAttribute(
      bones.map((_, i) => (i % 4 === 0 ? 1 : 0)),
      4,
    ),
  );
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function createBelt(body: Figure, height: number, hasShoulder: boolean): BufferGeometry {
  const store = { positions: [], bones: [], index: [] };
  band(
    body,
    height,
    [
      [-0.16, 0.13],
      [0.16, 0.13],
    ],
    () => BELLY,
    store,
  );
  if (hasShoulder)
    band(
      body,
      height,
      [
        [0.115, 0.585],
        [-0.13, 0.15],
      ],
      (y) => (y > 0.28 ? CHEST : BELLY),
      store,
    );
  return skinned(store);
}

/** m del centro de la cabeza al suelo de la figura, de pie y sentado. */
const HEAD_AT = [1.655, 0.795] as const;

function createHelmet(body: Figure, height: number, posture: number): BufferGeometry {
  const ball = new SphereGeometry(1, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.6);
  const faces = posture === 1 ? -1 : 1;
  const place = ball.getAttribute('position');
  const [positions, bones]: number[][] = [[], []];
  for (let i = 0; i < place.count; i++) {
    const [x, y, z] = [place.getX(i), place.getY(i), place.getZ(i)];
    // Baja más por la nuca que por la frente.
    const tilt = 0.32 * faces;
    const [up, along] = [
      y * Math.cos(tilt) + z * Math.sin(tilt),
      z * Math.cos(tilt) - y * Math.sin(tilt),
    ];
    positions!.push(
      ...toPiece(body, [x * 0.122, HEAD_AT[posture]! + 0.005 + up * 0.128, along * 0.132], height),
    );
    bones!.push(HEAD, 0, 0, 0);
  }
  const made = skinned({
    positions: positions!,
    bones: bones!,
    index: Array.from(ball.getIndex()!.array),
  });
  ball.dispose();
  return made;
}

const [center, grown, turned] = [new Vector3(), new Vector3(), new Quaternion()];
/** Lo que se apoya en la bolsa, y los m que lo separan de su centro. */
const LEANS: readonly { part: number; at: Vec3; gap: number }[] = [
  { part: HEAD, at: [0, 0.78, 0], gap: 0.24 },
  { part: CHEST, at: [0, 0.44, 0], gap: 0.26 },
];

/** Lo que lleva puesto un maniquí: cinturón, casco y el airbag que se le abre delante. */
export class Gear {
  readonly group = new Group();
  private readonly belt = new SkinnedMesh<BufferGeometry>(new BufferGeometry(), webbing);
  private readonly helmet = new SkinnedMesh<BufferGeometry>(new BufferGeometry(), shell);
  private readonly bag = new Mesh(new SphereGeometry(1, 28, 20), cloth);
  private bones: readonly Bone[] | null = null;
  private key = '';
  private wasOpen = false;

  constructor() {
    for (const mesh of [this.belt, this.helmet]) {
      mesh.frustumCulled = false;
      mesh.castShadow = true;
    }
    this.bag.castShadow = this.bag.receiveShadow = true;
    this.bag.visible = false;
    this.group.add(this.belt, this.helmet, this.bag);
  }

  update(
    bones: readonly Bone[] | undefined,
    gel: Gel | undefined,
    entity: EntityRecord,
    runtime: GameRuntime,
  ): void {
    const { belt, helmet, airbag, height, posture } = entity.params;
    this.group.visible = Boolean(bones && gel);
    if (!bones || !gel) return;
    if (bones !== this.bones) {
      this.bones = bones;
      const skeleton = new Skeleton(
        [...bones],
        PARTS.map(() => new Matrix4()),
      );
      for (const mesh of [this.belt, this.helmet]) mesh.bind(skeleton, new Matrix4());
    }
    const key = [belt, helmet, height, posture].join('/');
    if (key !== this.key) {
      this.key = key;
      this.belt.geometry.dispose();
      this.helmet.geometry.dispose();
      this.belt.geometry =
        posture === 1 && belt !== 2
          ? createBelt(gel.body, height!, belt === 1)
          : new BufferGeometry();
      this.helmet.geometry = helmet
        ? createHelmet(gel.body, height!, posture!)
        : new BufferGeometry();
    }
    const parts = gel.parts;
    const isGone = runtime.isGone(entity.id);
    this.belt.visible =
      posture === 1 &&
      belt !== 2 &&
      !isGone &&
      parts.includes(CHEST) &&
      parts.includes(BELLY) &&
      runtime.isBelted(entity.id) &&
      !runtime.isBeltSnapped(entity.id);
    this.helmet.visible = Boolean(helmet) && !isGone && parts.includes(HEAD);
    const age = airbag ? runtime.bagOf(entity) : null;
    this.bag.visible = age !== null;
    if (age === null) {
      this.wasOpen = false;
      return;
    }
    if (!this.wasOpen) sound.pop(0.9);
    this.wasOpen = true;
    // Se llena de golpe, y luego se va vaciando sobre las rodillas.
    const full = Math.min(1, age / 0.035);
    const left = 1 - 0.72 * Math.min(1, Math.max(0, age - 0.35) / 1.6);
    const { position, rotation } = runtime.poseOf(entity.id) ?? entity.transform;
    this.bag.quaternion.set(...rotation);
    const size = height! / 1.75;
    // Delante de él, por mucho que se le echen encima la cabeza y el pecho.
    grown.set(...position);
    turned.copy(this.bag.quaternion).invert();
    const ahead = LEANS.map(({ part, at, gap }) => {
      const bone = bones[part]!;
      if (!parts.includes(part)) return 0;
      center.set(...toPiece(gel.body, at, height!)).applyQuaternion(bone.quaternion);
      return center.add(bone.position).sub(grown).applyQuaternion(turned).z - gap * size;
    });
    const front = Math.max(-0.8 * size, Math.min(-0.44 * size, ...ahead));
    center.set(...toPiece(gel.body, [0, 0.1 + 0.46 * left, 0], height!)).setZ(front);
    this.bag.position.copy(center.applyQuaternion(this.bag.quaternion)).add(grown);
    this.bag.scale.set(0.3 * full, 0.31 * full * left, 0.2 * full * (0.4 + 0.6 * left));
    this.bag.scale.multiplyScalar(size);
  }

  dispose(): void {
    for (const mesh of [this.belt, this.helmet, this.bag]) mesh.geometry.dispose();
  }
}
