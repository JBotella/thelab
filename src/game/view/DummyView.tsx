import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type InstancedMesh,
} from 'three';
import { sound } from '@/engine/audio/SoundEngine';
import { effects } from '@/engine/rendering/effects';
import type { EntityRecord } from '@/entities/types';
import { floorUnder } from '@/game/level/zones';
import { isDummy, type Lump } from '@/game/runtime/Dummies';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { GEL_DENSITY, toPiece } from '@/systems/ballistics/figure';
import { Gel, scatter, type Track } from '@/systems/ballistics/gel';
import { createGel } from './gelMesh';
import { createTracks } from './gelTracks';
import { heardAt } from './heardAt';
import { createPuddle } from './puddle';

/** s entre dos veces que se rehace una piel que está cambiando, y s que se ve abierta la de una bala. */
const REDRAWS = 1.6;
const OPENS = 0.45;
/** Migas de gel en el aire o por el suelo, s que duran, y llamas y humos de cada maniquí. */
const CRUMBS = 260;
const STAYS = 9;
const FLAMES = 46;
const SMOKES = 14;
/** m de grueso del charco. */
const POOL = 0.006;
const [FIRE, SOOT] = [new Color('#ff7a1c'), new Color('#1f1b19')];
const holder = new Object3D();
const [place, way] = [new Vector3(), new Vector3()];

const skinLook = new MeshStandardMaterial({
  vertexColors: true,
  transparent: true,
  roughness: 0.24,
  metalness: 0,
});
const channelLook = new MeshStandardMaterial({ color: '#4a1f10', roughness: 0.7 });
const openLook = new MeshStandardMaterial({
  color: '#fff0d8',
  roughness: 0.3,
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
});
const slugLook = new MeshStandardMaterial({ color: '#c08a3e', roughness: 0.3, metalness: 0.8 });
const slugShape = new SphereGeometry(1, 12, 8);

/** Lo que se dibuja de un trozo. */
class Shown {
  readonly group = new Group();
  private readonly skin = new Mesh<BufferGeometry>(undefined, skinLook);
  private readonly channels = new Mesh<BufferGeometry>(undefined, channelLook);
  private readonly opening = new Mesh<BufferGeometry>(undefined, openLook);
  private readonly slugs = new Group();
  private version = -1;
  private tracks: readonly Track[] | null = null;
  /** Las balas que acaban de pasar, y s que hace. */
  private fresh: { tracks: readonly Track[]; age: number } | null = null;
  private wait = 0;

  constructor(private readonly lump: Lump) {
    this.skin.castShadow = this.skin.receiveShadow = true;
    // Los canales se ven a través del gel: van antes.
    this.channels.renderOrder = -1;
    this.opening.renderOrder = 1;
    this.group.add(this.channels, this.slugs, this.skin, this.opening);
  }

  update(dt: number): void {
    const { gel } = this.lump;
    this.wait -= dt;
    if (gel.version !== this.version && this.wait <= 0) {
      this.version = gel.version;
      this.wait = gel.isBurning ? REDRAWS : 0;
      this.skin.geometry.dispose();
      this.skin.geometry = createGel(gel);
    }
    if (gel.tracks !== this.tracks) {
      const added = gel.tracks.filter((track) => !this.tracks?.includes(track));
      if (this.tracks && added.length > 0) this.fresh = { tracks: added, age: 0 };
      this.tracks = gel.tracks;
      this.channels.geometry.dispose();
      this.channels.geometry = createTracks(gel.body, gel.height, gel.channels);
      this.slugs.clear();
      for (const { to, slug } of gel.tracks) {
        if (slug === null || !gel.isInside(to)) continue;
        const ball = new Mesh(slugShape, slugLook);
        ball.position.set(...toPiece(gel.body, to, gel.height));
        ball.scale.setScalar(Math.max(0.006, (slug * gel.size) / 2));
        this.slugs.add(ball);
      }
    }
    this.opening.visible = this.fresh !== null;
    if (!this.fresh) return;
    this.fresh.age += dt;
    const share = this.fresh.age / OPENS;
    this.opening.geometry.dispose();
    // Se abre de golpe, se cierra y rebota un poco.
    const open = Math.max(0, Math.sin(Math.min(1, share * 1.15) * Math.PI) * (1 - share * 0.5));
    this.opening.geometry = createTracks(gel.body, gel.height, this.fresh.tracks, open);
    if (share >= 1) this.fresh = null;
  }

  dispose(): void {
    for (const mesh of [this.skin, this.channels, this.opening]) mesh.geometry.dispose();
  }
}

/** Un maniquí, con los trozos que se le hayan soltado y el charco de lo que gotea. */
function Figure({ entity, runtime }: { entity: EntityRecord; runtime: GameRuntime }) {
  const group = useRef<Group>(null);
  const pool = useRef<Mesh>(null);
  const shown = useRef(new Map<Lump, Shown>());
  const { height, posture } = entity.params;
  /** El que se ve hasta que le pasa algo. */
  const whole = useMemo<Lump>(
    () => ({
      gel: new Gel(height!, posture),
      body: null,
      turned: { position: [0, 0, 0], rotation: [0, 0, 0, 1] },
    }),
    [height, posture],
  );
  const puddle = useMemo(
    () => createPuddle(1, 1, scatter(entity.id.length + height!)),
    [entity.id, height],
  );
  useEffect(() => () => puddle.dispose(), [puddle]);
  useEffect(() => {
    const all = shown.current;
    return () => {
      for (const one of all.values()) one.dispose();
      all.clear();
    };
  }, []);

  useFrame(({ clock }, delta) => {
    if (!group.current || !pool.current) return;
    const known = runtime.lumpsOf(entity.id);
    // El laboratorio aún no lo ha mirado, o acaba de cambiar de talla.
    const isKnown = known[0]?.gel.height === height && known[0]?.gel.posture === posture;
    const lumps = isKnown ? known : [whole];
    for (const [lump, one] of shown.current) {
      if (lumps.includes(lump)) continue;
      one.group.removeFromParent();
      one.dispose();
      shown.current.delete(lump);
    }
    const time = clock.elapsedTime;
    let dripped = 0;
    for (const lump of lumps) {
      let one = shown.current.get(lump);
      if (!one) {
        one = new Shown(lump);
        shown.current.set(lump, one);
        group.current.add(one.group);
      }
      one.update(delta);
      const { position, rotation } = runtime.lumpPose(lump, entity);
      one.group.position.set(...position);
      one.group.quaternion.set(...rotation);
      one.group.visible = lump.body !== null || !runtime.isGone(entity.id);
      dripped += lump.gel.dripped;
      if (one.group.visible) burn(lump.gel, one.group, time);
    }
    pool.current.visible = dripped > 0.02;
    if (!pool.current.visible) return;
    const [x, y, z] = runtime.poseOf(entity.id)?.position ?? entity.transform.position;
    const radius = Math.sqrt(dripped / GEL_DENSITY / POOL / Math.PI);
    pool.current.position.set(x, floorUnder([x, y, z]) + POOL / 2, z);
    pool.current.scale.set(radius, POOL, radius);
  });

  return (
    <>
      <group ref={group} />
      <mesh ref={pool} geometry={puddle} visible={false} receiveShadow>
        <meshStandardMaterial color="#c98a45" roughness={0.12} transparent opacity={0.8} />
      </mesh>
    </>
  );
}

/** Las llamas y el humo de lo que arde. */
function burn(gel: Gel, group: Group, time: number): void {
  const flames = gel.flames();
  if (flames.length === 0) return;
  group.updateMatrixWorld();
  const size = 0.35 + gel.size * 0.65;
  const at = (i: number) =>
    place
      .set(...toPiece(gel.body, flames[Math.floor(scatter(i) * flames.length)]!, gel.height))
      .applyMatrix4(group.matrixWorld);
  // Con poco fuego, pocas llamas.
  const count = Math.min(FLAMES, 4 + Math.ceil(flames.length / 3));
  for (let i = 0; i < count; i++) {
    const turns = time * (1 + scatter(i + 50) * 0.7) + scatter(i + 90);
    const strength = Math.sin((turns % 1) * Math.PI);
    const tall = (0.2 + scatter(i + 130) * 0.2) * size * (0.7 + strength * 0.5);
    at(i + Math.floor(turns) * 7.3);
    way.set((scatter(i + 170) - 0.5) * tall * 0.4, tall, (scatter(i + 210) - 0.5) * tall * 0.4);
    effects.flame(place, way, tall * 0.3, {
      color: FIRE,
      opacity: strength * 0.8,
      seed: scatter(i),
    });
  }
  const smokes = Math.min(SMOKES, 2 + Math.ceil(flames.length / 12));
  for (let i = 0; i < smokes; i++) {
    const age = (time * 0.25 * (0.8 + scatter(i + 11) * 0.4) + i / smokes) % 1;
    at(i + 300);
    place.x += (scatter(i + 12) - 0.5) * age * 0.5;
    place.y += (0.15 + age * 1.3) * size;
    place.z += (scatter(i + 13) - 0.5) * age * 0.5;
    const opacity = 0.55 * Math.min(1, age * 5) * (1 - age);
    const look = { color: SOOT, opacity, worn: age, seed: scatter(i + 14) };
    effects.puff(place, (0.12 + age * 0.3) * size, look);
  }
}

interface Crumb {
  readonly at: Vector3;
  readonly speed: Vector3;
  readonly size: number;
  readonly floor: number;
  age: number;
}

/** El gel que salta con cada bala, cada golpe y cada explosión. */
function Crumbs({ runtime }: { runtime: GameRuntime }) {
  const mesh = useRef<InstancedMesh>(null);
  const crumbs = useRef<Crumb[]>([]);
  useFrame(({ camera }, delta) => {
    if (!mesh.current) return;
    const dt = Math.min(delta, 0.05);
    for (const { at, along, amount } of runtime.takeSplashes()) {
      const count = Math.ceil(4 + amount * 34);
      for (let i = 0; i < count; i++) {
        const speed = new Vector3(...along).multiplyScalar(
          0.6 + Math.random() * 3 * (0.4 + amount),
        );
        const wide = 0.7 + amount * 2.2;
        speed.x += (Math.random() - 0.5) * wide;
        speed.y += Math.random() * wide * 0.7;
        speed.z += (Math.random() - 0.5) * wide;
        const size = 0.003 + Math.random() ** 2 * 0.016 * (0.35 + amount);
        crumbs.current.push({
          at: new Vector3(...at),
          speed,
          size,
          floor: floorUnder(at) + size * 0.5,
          age: 0,
        });
      }
      if (amount > 0.35)
        sound.strike('soft', amount / (1 + (heardAt(at, camera.position.toArray()).away / 6) ** 2));
    }
    if (crumbs.current.length > CRUMBS) crumbs.current.splice(0, crumbs.current.length - CRUMBS);
    crumbs.current = crumbs.current.filter((crumb) => (crumb.age += dt) < STAYS);
    crumbs.current.forEach(({ at, speed, size, floor, age }, i) => {
      if (at.y > floor) {
        speed.y -= 9.81 * dt;
        at.addScaledVector(speed, dt);
        if (at.y < floor) at.y = floor;
      }
      holder.position.copy(at);
      const turn = at.y > floor ? age * 9 : 0;
      holder.rotation.set(i * 1.7 + turn, i * 2.3, i * 0.9 + turn);
      const fades = Math.min(1, (STAYS - age) / 1.5);
      holder.scale.set(size * fades, size * 0.6 * fades, size * 0.8 * fades);
      holder.updateMatrix();
      mesh.current!.setMatrixAt(i, holder.matrix);
    });
    mesh.current.count = crumbs.current.length;
    mesh.current.visible = crumbs.current.length > 0;
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh
      ref={mesh}
      args={[undefined, undefined, CRUMBS]}
      visible={false}
      frustumCulled={false}
      castShadow
    >
      <icosahedronGeometry args={[1, 0]} />
      <meshStandardMaterial color="#dda25c" roughness={0.25} flatShading />
    </instancedMesh>
  );
}

/** Los maniquíes de gel balístico y todo lo que les pasa. */
export function DummyView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const dummies = useMemo(() => Object.values(entities).filter(isDummy), [entities]);
  return (
    <>
      {dummies.map((entity) => (
        <Figure key={entity.id} entity={entity} runtime={runtime} />
      ))}
      <Crumbs runtime={runtime} />
    </>
  );
}
