import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Matrix4, Quaternion, Vector3, type Group } from 'three';
import { dampFactor } from '@/core/math';
import { HAND_TORCH, type GameRuntime } from '@/game/runtime/GameRuntime';
import { isExploring, useSessionStore, type Heated } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';
import { isTorch, torchOf } from '@/systems/thermal/furnace';
import { describeMelt } from './AimProbe';
import { takeTorch } from './handTools';
import { FlameCones } from './TorchView';

/** Lo deprisa que la mano va a donde se mira (1/s). */
const HASTE = 14;
/** m de la boquilla al mango. */
const NECK = 0.16;

const ahead = new Vector3();
const goal = new Vector3();
const side = new Vector3();
const top = new Vector3();
const basis = new Matrix4();
const turn = new Quaternion();

/** s entre dos lecturas de lo que se tiene delante. */
const INTERVAL = 0.1;

function readHeated(runtime: GameRuntime): Heated | null {
  const target = runtime.torchTarget;
  if (!target) return null;
  const { entity, ...reading } = target;
  const melt = runtime.meltOf(entity);
  const melted = melt && (melt.melted > 0 || melt.cast) ? describeMelt(melt) : null;
  return { ...reading, name: runtime.pieceOf(entity).name, melted };
}

/** El soplete que se lleva en la mano: da llama mientras se mantiene el botón del ratón. */
export function HandTorch({ runtime }: { runtime: GameRuntime }) {
  const params = useSessionStore((state) => state.torch);
  const model = useMemo(() => params && torchOf({ type: 'chemistry.torch', params }), [params]);
  const hand = useRef<Group>(null);
  const pressed = useRef(false);

  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      const session = useSessionStore.getState();
      if (event.button !== 0 || !isExploring(session)) return;
      if (session.torch) {
        pressed.current = true;
        return;
      }
      const { aimed } = session;
      const isBusy = session.gripped || session.held || session.jar !== null;
      const entity =
        typeof aimed === 'string' ? useWorldStore.getState().world.entities[aimed] : undefined;
      if (entity && !isBusy && isTorch(entity)) takeTorch(entity);
    };
    const letGo = () => (pressed.current = false);
    window.addEventListener('mousedown', onDown);
    window.addEventListener('mouseup', letGo);
    // Al cambiar de ventana no llega el botón soltado.
    window.addEventListener('blur', letGo);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('mouseup', letGo);
      window.removeEventListener('blur', letGo);
      runtime.aimTorch(null);
    };
  }, [runtime]);

  const wait = useRef(0);
  useFrame((_, delta) => {
    wait.current += delta;
    if (wait.current < INTERVAL) return;
    wait.current = 0;
    const heated = readHeated(runtime);
    if (heated || useSessionStore.getState().heated) useSessionStore.setState({ heated });
  });

  useFrame(({ camera }, delta) => {
    const session = useSessionStore.getState();
    // Con las pinzas o un vaso en la mano, espera.
    const isBusy = runtime.carrying || runtime.holding || runtime.atControls;
    const isAiming = model !== null && isExploring(session) && !session.dash && !isBusy;
    const group = hand.current;
    if (!isAiming) {
      pressed.current = false;
      runtime.aimTorch(null);
      if (group) group.visible = false;
      return;
    }
    camera.getWorldDirection(ahead);
    runtime.aimTorch(model, camera.position.toArray(), ahead.toArray(), pressed.current);
    const torch = runtime.handTorch;
    if (!group || !torch) return;
    goal.set(...torch.from);
    // La llama sale hacia +X, con la bombona hacia abajo.
    ahead.set(...torch.along);
    side.crossVectors(ahead, camera.up).normalize();
    top.crossVectors(side, ahead);
    turn.setFromRotationMatrix(basis.makeBasis(ahead, top, side));
    if (group.visible) group.position.lerp(goal, dampFactor(HASTE, delta));
    else group.position.copy(goal);
    group.quaternion.copy(turn);
    group.visible = true;
  });

  if (!model) return null;
  const steel = <meshStandardMaterial color="#c9ced1" roughness={0.3} metalness={0.8} />;
  return (
    <group ref={hand} visible={false}>
      <FlameCones id={HAND_TORCH} model={model} runtime={runtime} />
      <mesh position={[NECK / -2, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <cylinderGeometry args={[0.009, 0.007, NECK, 16]} />
        {steel}
      </mesh>
      <group position={[-NECK, 0, 0]}>
        <mesh>
          <boxGeometry args={[0.05, 0.035, 0.035]} />
          <meshStandardMaterial color="#22282b" roughness={0.5} />
        </mesh>
        <mesh position={[-0.03, -0.1, 0]} rotation={[0, 0, -0.35]}>
          <cylinderGeometry args={[0.03, 0.03, 0.17, 20]} />
          <meshStandardMaterial color="#ff7a1a" roughness={0.45} />
        </mesh>
      </group>
    </group>
  );
}
