import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Color, Matrix4, Quaternion, Vector3, type Group, type Mesh } from 'three';
import { dampFactor, type Vec3 } from '@/core/math';
import { sound } from '@/engine/audio/SoundEngine';
import { effects } from '@/engine/rendering/effects';
import { HAND_REACH } from '@/game/runtime/HandGun';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useHandGun } from '@/state/handGun';
import { isExploring, isInControl, openTuner, useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';
import { SLOW_MOTION } from '@/systems/apparatus/ballistics';
import { Marks } from './BallisticsView';
import { takeGun } from './handTools';
import { heardAt } from './heardAt';
import { drawShot, LINGERS, scatter, timbreOf } from './shots';

/** Dónde queda la boca: m hacia delante, a la derecha y hacia arriba de los ojos. */
const HAND: Vec3 = [0.6, 0.2, -0.17];
/** Lo deprisa que la mano va a donde se mira, y lo que tarda en volver del retroceso (1/s). */
const HASTE = 30;
const SETTLES = 11;
/** m y rad que se va atrás por cada N·s, y como mucho. */
const KICKS = { back: 0.016, up: 0.045, most: 5 } as const;
/** Tamaño del fogonazo, y s que se ve el polvo de cada impacto. */
const FLASH = 0.2;
const DUST = 0.5;
const DUSTY = new Color('#b9b4aa');

const [ahead, side, top, goal, at, way] = Array.from({ length: 6 }, () => new Vector3()) as [
  Vector3,
  Vector3,
  Vector3,
  Vector3,
  Vector3,
  Vector3,
];
const basis = new Matrix4();
const turn = new Quaternion();

/** El cañón que se lleva en la mano: un disparo con cada clic. */
export function HandGunView({ runtime }: { runtime: GameRuntime }) {
  const params = useSessionStore((state) => state.gun);
  const hand = useRef<Group>(null);
  const body = useRef<Group>(null);
  const ball = useRef<Mesh>(null);
  const kick = useRef(0);
  const was = useRef({ shots: 0, since: Infinity, struck: 0, mouth: new Matrix4() });
  const dust = useRef<{ readonly at: Vector3; age: number; readonly big: number }[]>([]);

  // Lo que se le cambie a aquel del que es copia, también a él.
  useEffect(
    () =>
      useWorldStore.subscribe(({ world }, previous) => {
        const { gun, gunFrom } = useSessionStore.getState();
        const now = gun && gunFrom !== null ? world.entities[gunFrom]?.params : undefined;
        if (now && now !== previous.world.entities[gunFrom!]?.params)
          useSessionStore.setState({ gun: now });
      }),
    [],
  );

  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      const session = useSessionStore.getState();
      // Con el ratón libre se está en un panel, no apuntando.
      if (!isInControl(session) || session.gripped || session.held || session.jar !== null) return;
      if (session.gun) {
        if (event.button === 0) runtime.handGun.fire();
        if (event.button === 2) openTuner('gun');
        return;
      }
      const { aimed } = session;
      const pointed =
        typeof aimed === 'string' ? useWorldStore.getState().world.entities[aimed] : undefined;
      if (event.button === 0 && pointed?.type === 'ballistics.gun') takeGun(pointed);
    };
    // Con él en la mano, el botón derecho es para ajustarlo.
    const onMenu = (event: MouseEvent) => {
      if (useSessionStore.getState().gun) event.preventDefault();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('contextmenu', onMenu);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('contextmenu', onMenu);
    };
  }, [runtime]);

  useFrame(({ camera }, delta) => {
    const session = useSessionStore.getState();
    const { handGun } = runtime;
    const { gun } = handGun;
    const isBusy = runtime.carrying || runtime.holding || runtime.atControls;
    const isHeld = session.gun !== null && isExploring(session) && !session.dash && !isBusy;
    handGun.load(isHeld ? session.gun : null);
    const group = hand.current;
    if (group) {
      if (!isHeld) group.visible = false;
      else {
        camera.getWorldDirection(ahead);
        side.crossVectors(ahead, camera.up).normalize();
        runtime.aimGun(camera.position.toArray(), ahead.toArray(), side.toArray(), HAND);
        const { position, rotation } = gun.entity.transform;
        goal.set(...position);
        // Hacia +X sale la bala, con la empuñadura hacia abajo.
        ahead.set(1, 0, 0).applyQuaternion(turn.set(...rotation));
        side.crossVectors(ahead, camera.up).normalize();
        top.crossVectors(side, ahead);
        turn.setFromRotationMatrix(basis.makeBasis(ahead, top, side));
        if (group.visible && group.position.distanceTo(goal) < 0.5)
          group.position.lerp(goal, dampFactor(HASTE, delta));
        else group.position.copy(goal);
        group.quaternion.copy(turn);
        group.visible = true;
      }
    }
    kick.current *= Math.exp(-SETTLES * delta);
    if (body.current) {
      body.current.position.x = -kick.current * KICKS.back;
      body.current.rotation.z = kick.current * KICKS.up;
    }

    const last = was.current;
    last.since += delta;
    const { model, flight } = gun;
    const { round, powder, charge } = model;
    const speed = round.speed * charge;
    if (gun.shots !== last.shots) {
      last.shots = gun.shots;
      last.since = 0;
      last.struck = 0;
      kick.current = Math.min(KICKS.most, (round.mass + powder / 3) * speed + 0.15);
      const { position, rotation } = gun.entity.transform;
      last.mouth.compose(goal.set(...position), turn.set(...rotation), top.set(1, 1, 1));
      sound.shot(powder * 1000, speed, heardAt(position, camera.position.toArray()));
      useHandGun.setState({
        shots: gun.shots,
        metres: flight?.hits[0]?.metres ?? null,
        result: null,
      });
    }
    if (gun.result !== useHandGun.getState().result && gun.result !== null)
      useHandGun.setState({ result: gun.result });
    if (last.since < LINGERS) drawShot(last.mouth, FLASH, powder, gun.shots, last.since);

    for (const puff of dust.current) {
      puff.age += delta;
      const done = puff.age / DUST;
      for (let i = 0; i < 5 && done < 1; i++) {
        at.copy(puff.at);
        at.x += (scatter(i, 1) - 0.5) * 0.3 * done * puff.big;
        at.y += (scatter(i, 2) - 0.2) * 0.3 * done * puff.big;
        at.z += (scatter(i, 3) - 0.5) * 0.3 * done * puff.big;
        effects.puff(at, puff.big * (0.05 + 0.16 * done), {
          ...{ color: DUSTY, opacity: 0.4 * (1 - done), worn: done, seed: scatter(i, 4) },
        });
      }
    }
    dust.current = dust.current.filter(({ age }) => age < DUST);

    if (!ball.current) return;
    ball.current.visible = false;
    if (!flight) return;
    const [from, to] = [flight.points[0]!.at, flight.points.at(-1)!.at];
    at.set(...from);
    way.set(...to).sub(at);
    const long = way.length();
    if (long > 1e-6) way.divideScalar(long);
    const flown = (flight.age / SLOW_MOTION) * HAND_REACH;
    for (let hit = flight.hits[last.struck]; hit && flown >= hit.metres;) {
      last.struck++;
      const place = at.clone().addScaledVector(way, hit.metres - 0.02);
      const energy = (round.mass * speed ** 2) / 2;
      dust.current.push({ at: place, age: 0, big: Math.min(2, 0.5 + Math.cbrt(energy) * 0.05) });
      const away = place.distanceTo(camera.position);
      const strength = Math.min(1, 0.25 + energy * 3e-4);
      sound.strike(timbreOf(hit), strength / (1 + (away / 9) ** 2));
      hit = flight.hits[last.struck];
    }
    if (flown > long) return;
    ball.current.visible = true;
    ball.current.position.copy(at).addScaledVector(way, flown);
    ball.current.quaternion.setFromUnitVectors(top.set(0, 1, 0), way);
  });

  const dark = <meshStandardMaterial color="#22282b" roughness={0.5} metalness={0.3} />;
  const orange = <meshStandardMaterial color="#ff7a1a" roughness={0.45} />;
  return (
    <>
      <Marks gunOf={() => runtime.handGun.gun} runtime={runtime} />
      <mesh ref={ball} visible={false}>
        <capsuleGeometry args={[0.012, 0.03, 4, 10]} />
        <meshBasicMaterial color="#ffd08a" toneMapped={false} />
      </mesh>
      {params && (
        <group ref={hand} visible={false}>
          <group ref={body} scale={0.72}>
            <mesh position={[-0.15, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.017, 0.017, 0.3, 24]} />
              <meshStandardMaterial color="#c9ced1" roughness={0.3} metalness={0.8} />
            </mesh>
            <mesh position={[-0.02, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.022, 0.022, 0.035, 24]} />
              {orange}
            </mesh>
            <mesh position={[-0.36, -0.004, 0]}>
              <boxGeometry args={[0.22, 0.07, 0.05]} />
              {dark}
            </mesh>
            <mesh position={[-0.42, -0.085, 0]} rotation={[0, 0, -0.25]}>
              <boxGeometry args={[0.05, 0.12, 0.04]} />
              {orange}
            </mesh>
          </group>
        </group>
      )}
    </>
  );
}
