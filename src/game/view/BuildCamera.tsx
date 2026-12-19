import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Euler, Vector3 } from 'three';
import { centerOf, unionBounds, type Bounds } from '@/core/geometry';
import { clamp, dampFactor, subtract } from '@/core/math';
import { entityBounds } from '@/editor/transform';
import { BuildCameraInput } from '@/game/input/BuildCameraInput';
import { isTyping } from '@/game/input/isTyping';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { getSelected } from '@/state/editorStore';
import { useSurface } from './useSurface';

const SPEED = 5;
const FAST_FACTOR = 2.5;
const LOOK_SENSITIVITY = 0.004;
const PAN_SENSITIVITY = 0.008;
const ZOOM_STEP = 0.6;
const MAX_PITCH = Math.PI / 2 - 0.01;

/** Cámara libre del modo construcción. Parte de donde estuviera la vista y no sale de la nave. */
export function BuildCamera({ bounds, runtime }: { bounds: Bounds; runtime: GameRuntime }) {
  const surface = useSurface();
  const get = useThree((state) => state.get);
  const inputRef = useRef<BuildCameraInput | null>(null);
  const velocity = useRef(new Vector3());

  useEffect(() => {
    const input = new BuildCameraInput(surface);
    inputRef.current = input;

    // F: encuadrar la selección.
    const onKeyDown = (event: KeyboardEvent) => {
      const selected = getSelected();
      if (event.code !== 'KeyF' || isTyping(event) || selected.length === 0) return;
      const { camera } = get();
      const box = unionBounds(
        selected.map((entity) =>
          entityBounds({ ...entity, transform: runtime.poseOf(entity.id) ?? entity.transform }),
        ),
      );
      const distance = Math.hypot(...subtract(box.max, box.min)) * 1.1 + 0.4;
      const forward = camera.getWorldDirection(new Vector3());
      camera.position.set(...centerOf(box)).addScaledVector(forward, -distance);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      input.dispose();
      inputRef.current = null;
    };
  }, [surface, get, runtime]);

  useFrame(({ camera }, delta) => {
    const input = inputRef.current;
    if (!input) return;
    const { look, pan, zoom } = input.consume();

    const { x: pitch, y: yaw } = new Euler().setFromQuaternion(camera.quaternion, 'YXZ');
    camera.rotation.set(
      clamp(pitch - look.y * LOOK_SENSITIVITY, -MAX_PITCH, MAX_PITCH),
      yaw - look.x * LOOK_SENSITIVITY,
      0,
      'YXZ',
    );

    const [right, up, back] = input.readMove();
    const target = new Vector3(right, 0, back).applyQuaternion(camera.quaternion);
    target.y += up;
    target.clampLength(0, 1).multiplyScalar(SPEED * (input.fast ? FAST_FACTOR : 1));
    velocity.current.lerp(target, dampFactor(12, delta));
    camera.position.addScaledVector(velocity.current, delta);
    camera.translateX(-pan.x * PAN_SENSITIVITY);
    camera.translateY(pan.y * PAN_SENSITIVITY);
    camera.translateZ(zoom * ZOOM_STEP);
    camera.position.clamp(new Vector3(...bounds.min), new Vector3(...bounds.max));
  }, -1);

  return null;
}
