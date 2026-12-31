import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  Color,
  Quaternion,
  Vector3,
  type Group,
  type Matrix4,
  type Mesh,
  type MeshBasicMaterial,
  type MeshStandardMaterial,
} from 'three';
import { sound, type Timbre } from '@/engine/audio/SoundEngine';
import type { ApparatusModel } from '@/entities/apparatus';
import { LININGS, PLATES } from '@/entities/ballistics/data';
import { effects } from '@/engine/rendering/effects';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import {
  Charge,
  FireTest,
  Gun,
  Pendulum,
  SLOW_MOTION,
  Target,
  type Hit,
  type Hole,
} from '@/systems/apparatus/ballistics';
import { FollowPiece } from './FollowPiece';
import { heardAt } from './heardAt';
import { TIMBRES } from './timbres';

type Of<K extends ApparatusModel['kind']> = Extract<ApparatusModel, { kind: K }>;
interface Shown<K extends ApparatusModel['kind']> {
  readonly entity: EntityRecord;
  readonly model: Of<K>;
  readonly runtime: GameRuntime;
}

/** m a los que un disparo se oye a la mitad. */
const HEARD = 9;
/** s que dura el fogonazo. */
const FLASH = 0.13;
const [MUZZLE, POWDER, SPARK] = ['#ff8a2a', '#aeb1b2', '#ffb050'].map(
  (name) => new Color(name),
) as [Color, Color, Color];
/** Hacia dónde se abre el fogonazo por los lados, en vueltas. */
const SIDES = [0.05, 0.3, 0.55, 0.8] as const;
/** Bocanadas y chispas que deja cada disparo, y s que duran. */
const PUFFS = 14;
const SPARKS = 16;
const LINGERS = 1.9;
const [place, way] = [new Vector3(), new Vector3()];
const scatter = (i: number, seed: number) =>
  Math.abs((Math.sin(i * 127.1 + seed * 311.7) * 43758.5453) % 1);

const levelAt = (runtime: GameRuntime, entity: EntityRecord, camera: readonly number[]) => {
  const at = runtime.poseOf(entity.id)?.position ?? entity.transform.position;
  const away = Math.hypot(...at.map((n, i) => n - camera[i]!));
  return 1 / (1 + (away / HEARD) ** 2);
};

const PLATE_TIMBRES: Readonly<Record<Exclude<Hit['on'], object>, Timbre>> = {
  metal: 'metal',
  soft: 'wood',
  brittle: 'glass',
  fabric: 'soft',
  gel: 'soft',
  wall: 'hard',
};
function timbreOf({ on }: Hit): Timbre {
  if (typeof on === 'string') return PLATE_TIMBRES[on];
  const piece = useWorldStore.getState().world.entities[on.piece];
  return TIMBRES[piece?.materialId ?? ''] ?? 'hard';
}

/** El fogonazo, las chispas y el humo de un disparo, en la boca del cañón: sale hacia +X. */
function drawShot(mouth: Matrix4, h: number, powder: number, shot: number, age: number) {
  // Con aire solo sale un soplo.
  const power = powder > 0 ? Math.min(2.2, 0.55 + Math.cbrt(powder * 1000) * 0.5) : 0;
  const at = (x: number, y: number, z: number) => place.set(x, y, z).applyMatrix4(mouth);
  const toward = (x: number, y: number, z: number) => way.set(x, y, z).transformDirection(mouth);
  const flash = power > 0 ? Math.max(0, 1 - age / FLASH) : 0;
  if (flash > 0) {
    const seed = (shot * 0.37) % 1;
    const open = 0.6 + (1 - flash) * 0.6;
    const look = { color: MUZZLE, opacity: flash ** 0.5, seed, worn: 0.9 };
    effects.puff(at(h * 0.12 * power, 0, 0), h * 0.42 * power * open, {
      ...look,
      glow: 1,
      worn: 0.2,
    });
    toward(1, 0, 0).multiplyScalar(h * 1.7 * power * open);
    effects.jet(at(0, 0, 0), way, h * 0.3 * power, look);
    for (const [i, side] of SIDES.entries()) {
      const turn = (side + shot * 0.13) * Math.PI * 2;
      toward(0.75, Math.cos(turn), Math.sin(turn)).multiplyScalar(h * 0.75 * power * open);
      effects.jet(at(0, 0, 0), way, h * 0.13 * power, { ...look, seed: seed + i * 0.21 });
    }
  }
  for (let i = 0; power > 0 && i < SPARKS; i++) {
    const life = 0.15 + scatter(i, shot + 1) * 0.3;
    if (age > life) continue;
    const turn = scatter(i, shot + 2) * Math.PI * 2;
    const wide = 0.08 + scatter(i, shot + 3) * 0.35;
    toward(1, Math.cos(turn) * wide, Math.sin(turn) * wide);
    const gone = h * power * (4 + scatter(i, shot + 4) * 9) * age;
    at(0, 0, 0).addScaledVector(way, gone);
    place.y -= 4 * age * age;
    way.multiplyScalar(h * 0.22);
    effects.streak(place, way, 0.0035, { color: SPARK, opacity: 1 - age / life });
  }
  const amount = power > 0 ? power : 0.4;
  for (let i = 0; i < PUFFS; i++) {
    const done = age / (LINGERS * (0.55 + scatter(i, shot + 5) * 0.45));
    if (done >= 1) continue;
    const turn = scatter(i, shot + 6) * Math.PI * 2;
    const gone = h * amount * (0.3 + scatter(i, shot + 7) * 2.6) * (1 - Math.exp(-age * 6));
    const wide = gone * 0.28 * scatter(i, shot + 8);
    at(gone, Math.cos(turn) * wide, Math.sin(turn) * wide).y += age * 0.09;
    effects.puff(place, h * amount * (0.12 + 0.42 * (1 - Math.exp(-done * 3))), {
      color: POWDER,
      opacity: (power > 0 ? 0.42 : 0.14) * Math.min(1, age * 20) * (1 - done),
      worn: done,
      seed: scatter(i, shot + 9),
    });
  }
}

/** La bala, a cámara lenta y mucho más grande de lo que es; y el fogonazo. */
function Bullet({ entity, model, runtime }: Shown<'gun'>) {
  const { muzzle, round, color, slender, powder, height: h, reach } = model;
  const ball = useRef<Mesh>(null);
  const mouth = useRef<Group>(null);
  const since = useRef(Infinity);
  const heard = useRef<number | null>(null);
  /** En cuántas cosas ha dado ya. */
  const struck = useRef(Infinity);
  useFrame(({ camera }, delta) => {
    const gun = runtime.apparatusOf(entity.id);
    if (!(gun instanceof Gun) || !ball.current || !mouth.current) return;
    since.current += delta;
    if (gun.shots > (heard.current ?? gun.shots) && !runtime.replay.hasJumped) {
      since.current = 0;
      const { position } = runtime.poseOf(entity.id) ?? entity.transform;
      const speed = round.speed * model.charge;
      sound.shot(powder * 1000, speed, heardAt(position, camera.position.toArray()));
      struck.current = 0;
    }
    heard.current = gun.shots;
    const { flight } = gun;
    if (since.current < LINGERS)
      drawShot(mouth.current.matrixWorld, h, powder, gun.shots, since.current);
    ball.current.visible = false;
    if (!flight) return;
    const [{ at: start }] = flight.points as [(typeof flight.points)[number]];
    const distances = flight.points.map(({ at }) => Math.hypot(...at.map((n, i) => n - start[i]!)));
    // Hasta el final del banco tarda lo mismo sea cual sea la bala: se vería igual de rápido.
    const flown = (flight.age / SLOW_MOTION) * reach;
    const hit = flight.hits[struck.current];
    if (hit && flown >= hit.metres) {
      struck.current++;
      const strength = Math.min(1, 0.25 + round.mass * (round.speed * model.charge) ** 2 * 1.5e-4);
      sound.strike(timbreOf(hit), strength * levelAt(runtime, entity, camera.position.toArray()));
    }
    if (flown > distances.at(-1)!) return;
    ball.current.visible = true;
    ball.current.position.set(muzzle[0] + flown, muzzle[1], muzzle[2]);
  });
  const size = 0.012 + round.diameter;
  const isRubber = round.nose === 'rubber';
  return (
    <>
      <mesh ref={ball} visible={false} scale={[Math.min(Math.max(slender * 0.7, 1), 4), 1, 1]}>
        <sphereGeometry args={[size, 16, 12]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.5}
          metalness={isRubber ? 0 : 0.7}
          roughness={0.35}
        />
      </mesh>
      <group ref={mouth} position={[...muzzle]} />
    </>
  );
}

const MOST_MARKS = 40;
const OUT = new Vector3(0, 0, 1);

/** Los agujeros que ha hecho un cañón en piezas del jugador: van con ellas, se muevan como se muevan. */
function Marks({ entity, runtime }: { entity: EntityRecord; runtime: GameRuntime }) {
  const group = useRef<Group>(null);
  const spare = useMemo(() => ({ way: new Vector3(), turn: new Quaternion() }), []);
  useFrame(() => {
    const gun = runtime.apparatusOf(entity.id);
    if (!(gun instanceof Gun) || !group.current) return;
    for (const [i, disc] of group.current.children.entries()) {
      const mark = gun.marks[i];
      const pose = mark && !runtime.isGone(mark.id) ? runtime.poseOf(mark.id) : null;
      disc.visible = Boolean(pose);
      if (!mark || !pose) continue;
      const { position, rotation } = pose;
      const { way, turn } = spare;
      way.set(...mark.way).applyQuaternion(turn.set(...rotation));
      disc.position.set(...mark.at).applyQuaternion(turn);
      disc.position.add(way.clone().multiplyScalar(0.0015));
      disc.position.x += position[0];
      disc.position.y += position[1];
      disc.position.z += position[2];
      disc.quaternion.setFromUnitVectors(OUT, way);
      disc.scale.setScalar(Math.max(0.006, mark.size));
    }
  });
  return (
    <group ref={group}>
      {Array.from({ length: MOST_MARKS }, (_, i) => (
        <mesh key={i} visible={false}>
          <circleGeometry args={[1, 16]} />
          <meshStandardMaterial color="#120e0a" roughness={1} />
        </mesh>
      ))}
    </group>
  );
}

const MOST_HOLES = 14;

/** La placa de su material, con sus agujeros; o sus añicos. */
function Plate({
  entity,
  model: { plate, millimetres, height, lift, whole },
  runtime,
}: Shown<'target'>) {
  const pane = useRef<Mesh>(null);
  const holes = useRef<Group>(null);
  const shards = useRef<Group>(null);
  const drawn = useRef<readonly Hole[] | null>(null);
  const { color, kind } = PLATES[plate]!;
  const thick = millimetres / 1000;
  const isClear = kind === 'gel' || kind === 'brittle';
  useFrame(() => {
    const target = runtime.apparatusOf(entity.id);
    if (!(target instanceof Target) || !holes.current) return;
    if (pane.current) pane.current.visible = !target.shattered;
    if (shards.current) shards.current.visible = target.shattered;
    holes.current.visible = !target.shattered;
    if (drawn.current === target.holes) return;
    drawn.current = target.holes;
    for (const [i, one] of holes.current.children.entries()) {
      const hole = target.holes[i];
      one.visible = hole !== undefined;
      if (!hole) continue;
      const long = Math.max(0.002, hole.through ? thick : hole.depth);
      // La marca queda en la cara por la que entra, o en las dos si la cruza.
      one.position.set(hole.through ? 0 : (-hole.way * (thick - long)) / 2, hole.at[1], hole.at[0]);
      const wide = Math.max(hole.size / 2, whole * 0.012);
      one.scale.set(wide, long + 0.0016, wide);
    }
  });
  return (
    <group position={[0, lift, 0]}>
      <mesh ref={pane} castShadow>
        <boxGeometry args={[thick + 0.001, height * 1.004, height * 1.004]} />
        <meshStandardMaterial
          color={color}
          metalness={kind === 'metal' && plate !== 4 ? 0.75 : 0}
          roughness={isClear ? 0.08 : 0.6}
          transparent={isClear}
          opacity={isClear ? 0.45 : 1}
          depthWrite={!isClear}
        />
      </mesh>
      <group ref={holes}>
        {Array.from({ length: MOST_HOLES }, (_, i) => (
          <mesh key={i} visible={false} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[1, 1, 1, 14]} />
            <meshStandardMaterial color="#14100c" roughness={1} />
          </mesh>
        ))}
      </group>
      <group ref={shards} visible={false}>
        {Array.from({ length: 16 }, (_, i) => (
          <mesh
            key={i}
            position={[
              Math.sin(i * 2.4) * height * 0.35,
              -height * 0.5 - whole * 0.05,
              ((i * 0.618) % 1) * height - height / 2,
            ]}
            rotation={[i, i * 1.7, i * 0.6]}
          >
            <boxGeometry args={[thick, height * 0.07, height * 0.05]} />
            <meshStandardMaterial color={color} transparent opacity={0.6} roughness={0.05} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** El bloque del péndulo y sus varillas. */
function Swinging({ entity, model: { size, length, top }, runtime }: Shown<'pendulum'>) {
  const arm = useRef<Group>(null);
  useFrame(() => {
    const pendulum = runtime.apparatusOf(entity.id);
    if (!(pendulum instanceof Pendulum) || !arm.current) return;
    arm.current.rotation.z = -pendulum.angle;
  });
  return (
    <group ref={arm} position={[0, top, 0]}>
      <mesh position={[0, -length, 0]} castShadow>
        <boxGeometry args={[size, size, size]} />
        <meshStandardMaterial color="#9c7446" roughness={0.85} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * size * 0.35, -length / 2, 0]}>
          <cylinderGeometry args={[size * 0.02, size * 0.02, length, 6]} />
          <meshStandardMaterial color="#3a4046" />
        </mesh>
      ))}
    </group>
  );
}

const HOT = [new Color('#3a0a02'), new Color('#ff5a1a'), new Color('#ffc46b')] as const;

/** La placa en su horno: el resplandor por los bordes, y cómo se pone por detrás. */
function Burning({
  entity,
  model: { height: h, lining, millimetres },
  runtime,
}: Shown<'fireTest'>) {
  const face = useRef<Mesh>(null);
  const glow = useRef<Mesh>(null);
  const flames = useRef<Group>(null);
  const { color } = LININGS[lining]!;
  const own = useMemo(() => new Color(color), [color]);
  const char = useMemo(() => new Color('#1a1512'), []);
  const thick = Math.min(h * 0.4, Math.max(h * 0.02, millimetres / 1000));
  useFrame(() => {
    const test = runtime.apparatusOf(entity.id);
    if (!(test instanceof FireTest) || !face.current || !glow.current || !flames.current) return;
    const { back, fire, lost, failed } = test.state;
    const material = face.current.material as MeshStandardMaterial;
    face.current.visible = lost < 1;
    // Se tuesta por detrás, y a partir de 500 °C brilla.
    material.color.copy(own).lerp(char, Math.min(0.85, Math.max(0, (back - 120) / 400)));
    material.emissive.copy(HOT[1]);
    material.emissiveIntensity = Math.max(0, (back - 480) / 350);
    const light = glow.current.material as MeshBasicMaterial;
    const heat = Math.min(1, Math.max(0, (fire - 20) / 900));
    light.color.copy(HOT[0]).lerp(heat > 0.6 ? HOT[2] : HOT[1], heat);
    if (!test.lit) return;
    const isOpen = lost >= 1;
    const z = isOpen || failed?.how === 'burns' ? h * 0.12 : h * -0.2;
    for (let i = 0; i < 9; i++) {
      place.set(h * (-0.26 + i * 0.065), h * -0.37, z).applyMatrix4(flames.current.matrixWorld);
      way.set(0, h * (0.42 + scatter(i, 3) * 0.2) * (isOpen ? 1.6 : 1), 0);
      effects.flame(place, way, h * 0.1, { color: MUZZLE, opacity: 0.9, seed: scatter(i, 5) });
    }
  });
  return (
    <>
      <mesh ref={glow} position={[0, h * 0.01, h * -0.265]}>
        <planeGeometry args={[h * 0.66, h * 0.78]} />
        <meshBasicMaterial color="#3a0a02" toneMapped={false} />
      </mesh>
      <group ref={flames} />
      <mesh ref={face} position={[0, h * 0.01, h * 0.24 - thick / 2]} castShadow>
        <boxGeometry args={[h * 0.655, h * 0.775, thick]} />
        <meshStandardMaterial color={color} roughness={0.8} />
      </mesh>
    </>
  );
}

/** La bola de la carga, que falta mientras se pone otra. */
function Ball({ entity, model: { radius: r }, runtime }: Shown<'charge'>) {
  const ball = useRef<Mesh>(null);
  useFrame(() => {
    const charge = runtime.apparatusOf(entity.id);
    if (ball.current && charge instanceof Charge)
      (ball.current.material as MeshStandardMaterial).color.set(
        charge.ready ? '#d8402f' : '#3a3330',
      );
  });
  return (
    <mesh ref={ball} position={[0, r * 0.5, 0]}>
      <sphereGeometry args={[r * 0.52, 20, 14]} />
      <meshStandardMaterial color="#d8402f" roughness={0.5} />
    </mesh>
  );
}

/** Lo que se ve en el sótano: disparos, placas, fuego y explosiones. */
export function BallisticsView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const shown = useMemo(
    () => Object.values(entities).filter(({ type }) => getPart(type).category === 'ballistics'),
    [entities],
  );
  const guns = shown.filter(({ type }) => type === 'ballistics.gun');
  const pieces = shown.map((entity) => {
    const model = getPart(entity.type).apparatus?.(entity.params);
    return (
      <FollowPiece key={entity.id} id={entity.id} runtime={runtime}>
        {model?.kind === 'gun' && <Bullet {...{ entity, model, runtime }} />}
        {model?.kind === 'target' && <Plate {...{ entity, model, runtime }} />}
        {model?.kind === 'pendulum' && <Swinging {...{ entity, model, runtime }} />}
        {model?.kind === 'fireTest' && <Burning {...{ entity, model, runtime }} />}
        {model?.kind === 'charge' && <Ball {...{ entity, model, runtime }} />}
      </FollowPiece>
    );
  });
  return (
    <>
      {pieces}
      {guns.map((entity) => (
        <Marks key={entity.id} entity={entity} runtime={runtime} />
      ))}
    </>
  );
}
