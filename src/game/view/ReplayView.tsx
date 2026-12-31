import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Vector3 } from 'three';
import type { ActionId } from '@/core/keys';
import type { EntityId } from '@/entities/types';
import { isTyping } from '@/game/input/isTyping';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { isKey } from '@/state/keys';
import { closeReplay, openReplay, paceReplay, playReplay, useReplay } from '@/state/replay';
import { isExploring, useSessionStore } from '@/state/sessionStore';
import { timeFlow } from './timeFlow';

/** Las que mueven la cámara: las atiende PlayerInput. */
const MOVES: readonly ActionId[] = ['forward', 'back', 'left', 'right', 'sprint'];
/** Las que siguen haciendo lo suyo. */
const KEEPS: readonly ActionId[] = ['capture', 'stats'];
/** s que salta cada pulsación, y los de cada paso de la rueda. */
const JUMP = 1;
const NOTCH = 1 / 60;
const INTERVAL = 0.08;

const along = new Vector3();

/** La repetición: sus teclas, lo que sigue la cámara y lo que enseña su barra. */
export function ReplayView({ runtime }: { runtime: GameRuntime }) {
  const get = useThree((state) => state.get);
  const followed = useRef<{ id: EntityId; at: Vector3 } | null>(null);
  const wait = useRef(0);

  useFrame(({ camera }) => {
    const { replay } = runtime;
    const { active } = useSessionStore.getState();
    timeFlow.pace = replay.isOn ? (replay.isPlaying && active ? replay.speed : 0) : 1;
    if (!replay.isOn) return;
    const { current } = followed;
    const pose = current && replay.poseOf(current.id);
    if (current && pose) {
      // La cámara va con ello, sin girar: se puede seguir rodeándolo.
      const [x, y, z] = pose.position;
      camera.position.x += x - current.at.x;
      camera.position.y += y - current.at.y;
      camera.position.z += z - current.at.z;
      current.at.set(x, y, z);
    }
    wait.current -= timeFlow.real;
    if (wait.current > 0) return;
    wait.current = INTERVAL;
    const { left, length, speed, isPlaying } = replay;
    useReplay.setState({
      shown: { left, length, speed, isPlaying, isFollowing: current !== null },
    });
  }, -0.5);

  useEffect(() => {
    const { replay } = runtime;
    const follow = (id: EntityId | null) => {
      const pose = id && replay.poseOf(id);
      followed.current = pose ? { id, at: new Vector3(...pose.position) } : null;
    };
    const open = () => {
      openReplay(runtime);
      // De viaje, la cámara va con lo que se conduce.
      follow(replay.isOn ? (replay.seen?.riding ?? null) : null);
    };
    const turnFollow = () => {
      if (followed.current) return follow(null);
      const { camera } = get();
      const id = replay.moverNear(
        camera.position.toArray(),
        camera.getWorldDirection(along).toArray(),
      );
      follow(id);
      if (!id) useSessionStore.setState({ notice: 'Ahí no se mueve nada en este momento.' });
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event) || !isExploring(useSessionStore.getState())) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const isOurs = isKey(event, 'replay');
      if (!replay.isOn && !isOurs) return;
      if (replay.isOn && [...MOVES, ...KEEPS].some((id) => isKey(event, id))) return;
      if (event.code === 'Escape') return;
      // Mientras se ve, las demás teclas no tocan el laboratorio.
      event.preventDefault();
      event.stopImmediatePropagation();
      if (isOurs) {
        if (event.repeat) return;
        if (replay.isOn) closeReplay(runtime);
        else open();
      } else if (event.code === 'ArrowLeft') replay.seek(-JUMP);
      else if (event.code === 'ArrowRight') replay.seek(JUMP);
      else if (event.code === 'ArrowUp') paceReplay(runtime, 1);
      else if (event.code === 'ArrowDown') paceReplay(runtime, -1);
      else if (event.repeat) return;
      else if (isKey(event, 'jump')) playReplay(runtime);
      else if (isKey(event, 'use')) turnFollow();
    };
    const onWheel = (event: WheelEvent) => {
      if (!replay.isOn || !isExploring(useSessionStore.getState())) return;
      event.stopImmediatePropagation();
      replay.isPlaying = false;
      replay.seek(event.deltaY < 0 ? NOTCH : -NOTCH);
    };
    const onMouse = (event: MouseEvent) => {
      if (replay.isOn && isExploring(useSessionStore.getState())) event.stopImmediatePropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('wheel', onWheel, true);
    window.addEventListener('mousedown', onMouse, true);
    // Construyendo no hay repetición.
    const unsubscribe = useSessionStore.subscribe(({ mode, returns }, previous) => {
      if (replay.isOn && (mode !== 'explore' || returns !== previous.returns)) closeReplay(runtime);
    });
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('wheel', onWheel, true);
      window.removeEventListener('mousedown', onMouse, true);
      unsubscribe();
      closeReplay(runtime);
    };
  }, [runtime, get]);

  return null;
}
