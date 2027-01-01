import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DodecahedronGeometry,
  Euler,
  Matrix4,
  Quaternion,
  Vector3,
  type Group,
  type Mesh,
  type InstancedMesh,
  type MeshStandardMaterial,
} from 'three';
import type { Vec3 } from '@/core/math';
import { sound } from '@/engine/audio/SoundEngine';
import { HEAD, PRESS, PRESS_PANES, punchOf, supportOf, watchesPress } from '@/game/level/press';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { getMaterial } from '@/materials/catalog';
import { usePress } from '@/state/press';
import { isExploring, useSessionStore } from '@/state/sessionStore';
import { heardAt } from './heardAt';
import { useMaterialLibrary } from './MaterialLibraryContext';
import { buildOwn, buildSpecimen } from './specimens';

const { x: X, z: Z, half: HALF, bed: BED, anvil: ANVIL } = PRESS;
const INTERVAL = 0.08;
/** Hasta donde llegan los vástagos, dentro de la viga. */
const RAMS = 5.2;
const PIECES = 90;
const GRAVITY = 9.81;
/** Parte de la altura de un coche entre dos crujidos. */
const CRUNCH = 0.018;
const WORLD: Vec3 = [X, 1.3, Z];

const seeds = Array.from({ length: PIECES }, (_, i) => {
  const r = (k: number) => {
    const n = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453;
    return n - Math.floor(n);
  };
  const angle = r(1) * Math.PI * 2;
  return {
    at: [r(2) - 0.5, r(3), r(4) - 0.5] as const,
    // La mayoría se queda debajo del plato.
    goes: [Math.cos(angle), 0.6 + r(5) * 1.4, Math.sin(angle)] as const,
    speed: i % 3 === 0 ? 0.9 + r(6) * 1.7 : 0.1 + r(6) * 0.4,
    size: 0.25 + r(7) * 0.75,
    turn: new Euler(r(8) * 6, r(9) * 6, r(10) * 6),
  };
});
const matrix = new Matrix4();
const [spot, turn, size] = [new Vector3(), new Quaternion(), new Vector3()];

/** La prensa: el plato que baja, la pieza que se deforma y los trozos de la que se rompe. */
export function PressView({ runtime }: { runtime: GameRuntime }) {
  const library = useMaterialLibrary();
  const [{ kind, pieces }, setPiece] = useState({ kind: 0, pieces: 0 });
  // Cada pieza nueva es otra malla, sin aplastar.
  const specimen = useMemo(() => {
    const { own, specimen: one } = runtime.crusher;
    if (kind < 0 && own) return buildOwn(one, own.pieces, (id) => library.get(id));
    return (pieces >= 0 ? buildSpecimen(Math.max(0, kind), (id) => library.get(id)) : null)!;
  }, [kind, pieces, library, runtime]);
  useEffect(() => () => specimen.dispose(), [specimen]);
  const rubble = useMemo(() => new DodecahedronGeometry(1, 0), []);
  useEffect(() => () => rubble.dispose(), [rubble]);

  const head = useRef<Group>(null);
  const holder = useRef<Group>(null);
  const anvil = useRef<Group>(null);
  const punch = useRef<Mesh>(null);
  const chunks = useRef<InstancedMesh>(null);
  const skin = useRef<MeshStandardMaterial>(null);
  const wait = useRef(0);
  const heard = useRef({ broken: false, yielded: false, strain: 0, pieces: 0 });

  useFrame(({ camera }, delta) => {
    const { crusher: press } = runtime;
    const near = watchesPress(runtime.eye);
    if (near !== usePress.getState().isNear) usePress.setState({ isNear: near });
    if (press.kind !== kind || press.pieces !== pieces)
      setPiece({ kind: press.kind, pieces: press.pieces });
    wait.current += delta;
    if (wait.current > INTERVAL) {
      wait.current = 0;
      const { record, force, hasMaxed } = press;
      const isWaiting = near && !press.isMine && runtime.onPress.length > 0;
      if (isWaiting !== usePress.getState().isWaiting) usePress.setState({ isWaiting });
      if (press.isEmpty !== usePress.getState().isEmpty)
        usePress.setState({ isEmpty: press.isEmpty });
      const shown = usePress.getState();
      if (
        near &&
        (shown.record !== record || shown.force !== force || shown.one !== press.specimen)
      )
        usePress.setState({ record, force, hasMaxed, one: press.specimen });
      if (shown.limit !== press.limit) usePress.setState({ limit: press.limit });
    }

    const { is, height, area } = press.specimen;
    // Con algo del jugador en la bancada, lo de muestra se aparta para que se vea.
    const isMine = press.isEmpty || (usePress.getState().isWaiting && !press.isMoving);
    const support = supportOf(press.specimen);
    const plate = runtime.pressHead;
    const at = plate - punchOf(press.specimen);
    if (head.current) head.current.position.y = plate;
    if (punch.current) punch.current.visible = support === ANVIL && !isMine;
    if (anvil.current) anvil.current.visible = support === ANVIL && !isMine;
    if (holder.current) {
      holder.current.position.y = support;
      holder.current.visible = !press.isBroken && press.kind === kind && !isMine;
    }
    specimen.squash(press.record.strain);

    if (chunks.current) {
      const mesh = chunks.current;
      mesh.visible = press.isBroken && !isMine;
      if (press.isBroken) {
        skin.current?.color.set(
          press.own
            ? getMaterial(press.own.pieces[0]!.materialId).visual.color
            : is === 'melon'
              ? '#d8333c'
              : '#a9a7a0',
        );
        const wide = is === 'melon' ? height : Math.sqrt(area);
        const room = Math.max(0.006, at - support);
        seeds.forEach(({ at: from, goes, speed, size: big, turn: tilt }, i) => {
          const t = press.age;
          const out = speed * Math.min(t, 1.1);
          const x = from[0] * wide + goes[0] * out;
          const z = from[2] * wide + goes[2] * out;
          const isOn = Math.abs(x) < 0.48 && Math.abs(z) < 0.48;
          const radius = big * height * 0.16;
          const floor = (isOn ? support : BED) + radius * 0.5;
          let y = support + from[1] * height + goes[1] * speed * t - (GRAVITY * t * t) / 2;
          y = Math.max(floor, y);
          // Lo que sigue debajo del plato se aplasta con él.
          const flat = isOn ? Math.min(1, room / (radius * 2)) : 1;
          if (isOn) y = Math.min(y, support + Math.max(radius * flat, room - radius * flat));
          spot.set(x, y, z);
          size.set(radius / Math.sqrt(flat), radius * flat, radius / Math.sqrt(flat));
          mesh.setMatrixAt(i, matrix.compose(spot, turn.setFromEuler(tilt), size));
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
    }

    // Lo que se oye: el chasquido al ceder, y la chapa del coche mientras se arruga.
    const was = heard.current;
    if (was.pieces !== press.pieces)
      Object.assign(was, { broken: false, yielded: false, strain: 0, pieces: press.pieces });
    const session = useSessionStore.getState();
    if (!isExploring(session) && session.mode !== 'build') return;
    const place = heardAt(WORLD, camera.position.toArray());
    const close = (place.isWalled ? 0.25 : 1) / (1 + (place.away / 7) ** 2);
    if (press.isBroken && !was.broken) {
      if (is === 'melon') sound.impact('soft', close);
      else {
        sound.knock('thud', 0.8, 18, place);
        sound.impact('hard', close);
      }
    }
    const yielded = press.record.yielded !== null;
    if (yielded && !was.yielded && is === 'car') sound.shatter(0.5 * close);
    else if (yielded && !was.yielded && is === 'wood') sound.impact('wood', close);
    was.broken = press.isBroken;
    was.yielded = yielded;
    if ((is === 'car' || is === 'wood') && press.record.strain - was.strain > CRUNCH) {
      was.strain = press.record.strain;
      if (is === 'car') sound.knock('clonk', 0.25 + 0.3 * Math.random(), 7, place);
      else sound.impact('wood', 0.5 * close);
    }
  });

  return (
    <>
      <group ref={head} position={[X, PRESS.top, Z]}>
        <mesh position={[0, 0.03, 0]} castShadow receiveShadow>
          <boxGeometry args={[HALF.x * 2, 0.06, HALF.z * 2]} />
          <meshStandardMaterial color="#9aa3a8" roughness={0.3} metalness={0.8} />
        </mesh>
        <mesh position={[0, 0.06 + (HEAD - 0.06) / 2, 0]} castShadow>
          <boxGeometry args={[HALF.x * 2 - 0.1, HEAD - 0.06, HALF.z * 2 - 0.1]} />
          <meshStandardMaterial color="#e76624" roughness={0.5} metalness={0.2} />
        </mesh>
        <mesh ref={punch} position={[0, -PRESS.punch / 2, 0]} castShadow>
          <boxGeometry args={[0.96, PRESS.punch, 0.96]} />
          <meshStandardMaterial color="#8b959a" roughness={0.3} metalness={0.8} />
        </mesh>
        {[-1.1, 1.1].map((z) => (
          <mesh key={z} position={[0, HEAD + (RAMS - PRESS.top) / 2, z]}>
            <cylinderGeometry args={[0.3, 0.3, RAMS - PRESS.top, 32]} />
            <meshStandardMaterial color="#d5dbde" roughness={0.15} metalness={0.95} />
          </mesh>
        ))}
      </group>
      <group ref={anvil}>
        <mesh position={[X, (BED + ANVIL) / 2, Z]} castShadow receiveShadow>
          <boxGeometry args={[0.96, ANVIL - BED, 0.96]} />
          <meshStandardMaterial color="#59636a" roughness={0.4} metalness={0.7} />
        </mesh>
      </group>
      <group ref={holder} position={[X, ANVIL, Z]}>
        <primitive object={specimen.group} />
      </group>
      <group position={[X, 0, Z]}>
        <instancedMesh
          ref={chunks}
          args={[rubble, undefined, PIECES]}
          frustumCulled={false}
          castShadow
        >
          <meshStandardMaterial ref={skin} roughness={0.9} flatShading />
        </instancedMesh>
      </group>
      {PRESS_PANES.map(({ shape, position }, i) => (
        <mesh key={i} position={position} renderOrder={2}>
          <boxGeometry
            args={shape.kind === 'box' ? [shape.width, shape.height, shape.depth] : undefined}
          />
          <meshStandardMaterial
            color="#cfe9f2"
            transparent
            opacity={0.09}
            roughness={0.05}
            depthWrite={false}
          />
        </mesh>
      ))}
    </>
  );
}
