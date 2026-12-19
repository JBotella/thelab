import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Euler, MathUtils, Quaternion, Vector3, type Camera, type PerspectiveCamera } from 'three';
import { centerOf, unionBounds, type Bounds } from '@/core/geometry';
import { clamp, dampFactor, subtract } from '@/core/math';
import { entityBounds } from '@/editor/transform';
import { BuildCameraInput } from '@/game/input/BuildCameraInput';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { getSelected, useEditorStore } from '@/state/editorStore';
import { Aim } from './Aim';
import { useSurface } from './useSurface';

const SPEED = 5;
const FAST_FACTOR = 2.5;
const LOOK_SENSITIVITY = 0.004;
const ORBIT_SENSITIVITY = 0.006;
/** Cada paso de la rueda recorre esta parte de la distancia a lo señalado. */
const ZOOM_FRACTION = 0.16;
/** Metros. Más cerca no se avanza, para no atravesar lo que se mira. */
const CLOSEST = 0.12;
/** Distancia del centro de giro si no se señala nada. */
const DEFAULT_DISTANCE = 5;
const MAX_PITCH = Math.PI / 2 - 0.01;

const forwardOf = (camera: Camera) => camera.getWorldDirection(new Vector3());

/** Gira la vista y devuelve el giro aplicado. */
function turn(camera: Camera, yawBy: number, pitchBy: number): Quaternion {
  const before = camera.quaternion.clone();
  const { x: pitch, y: yaw } = new Euler().setFromQuaternion(before, 'YXZ');
  camera.rotation.set(clamp(pitch + pitchBy, -MAX_PITCH, MAX_PITCH), yaw + yawBy, 0, 'YXZ');
  return new Quaternion().multiplyQuaternions(camera.quaternion, before.invert());
}

/** Parte del camino de `from` a `from + offset` que no se sale de los límites. */
function reachable(from: Vector3, offset: Vector3, { min, max }: Bounds): number {
  return Math.min(
    1,
    ...([0, 1, 2] as const).map((axis) => {
      const step = offset.getComponent(axis);
      const limit = step > 0 ? max[axis] : min[axis];
      return step === 0 ? 1 : Math.max(0, (limit - from.getComponent(axis)) / step);
    }),
  );
}

/** Cámara libre del modo construcción. Parte de donde estuviera la vista y no sale de la nave. */
export function BuildCamera({ bounds, runtime }: { bounds: Bounds; runtime: GameRuntime }) {
  const surface = useSurface();
  const get = useThree((state) => state.get);
  const inputRef = useRef<BuildCameraInput | null>(null);
  const velocity = useRef(new Vector3());
  /** Centro de la órbita y referencia del desplazamiento. */
  const pivot = useRef(new Vector3());
  /** De ahí a la cámara mientras se orbita, aunque una pared obligue a acercarse. */
  const arm = useRef(new Vector3());

  useEffect(() => {
    const camera = () => get().camera;
    const aim = new Aim(surface, camera, runtime);
    const pointed = (event: MouseEvent) => {
      const hit = aim.pick(aim.sight(aim.toScreen(event)));
      if (hit) return new Vector3(...hit.point);
      return forwardOf(camera()).multiplyScalar(DEFAULT_DISTANCE).add(camera().position);
    };

    const input = new BuildCameraInput(surface, {
      onGrab: (event) => {
        pivot.current.copy(pointed(event));
        arm.current.copy(camera().position).sub(pivot.current);
      },
      onCenter: (event) => {
        const point = pointed(event);
        const forward = forwardOf(camera());
        const depth = point.clone().sub(camera().position).dot(forward);
        camera().position.copy(point).addScaledVector(forward, -depth);
      },
      onZoom: (event, steps) => {
        const { position } = camera();
        const offset = pointed(event).sub(position);
        const distance = offset.length();
        const step =
          steps > 0
            ? Math.min(distance * ZOOM_FRACTION, Math.max(0, distance - CLOSEST))
            : -Math.max(distance, 0.5) * ZOOM_FRACTION;
        position.addScaledVector(offset.normalize(), step);
      },
    });
    inputRef.current = input;

    const frameSelection = () => {
      const selected = getSelected();
      if (selected.length === 0) return;
      const box = unionBounds(
        selected.map((entity) =>
          entityBounds({ ...entity, transform: runtime.poseOf(entity.id) ?? entity.transform }),
        ),
      );
      const distance = Math.hypot(...subtract(box.max, box.min)) * 1.1 + 0.4;
      const { position } = camera();
      position.set(...centerOf(box)).addScaledVector(forwardOf(camera()), -distance);
    };
    const unsubscribe = useEditorStore.subscribe((state, previous) => {
      if (state.frameRequests !== previous.frameRequests) frameSelection();
    });
    return () => {
      unsubscribe();
      input.dispose();
      inputRef.current = null;
    };
  }, [surface, get, runtime]);

  useFrame(({ camera, size }, delta) => {
    const input = inputRef.current;
    if (!input) return;
    const { look, orbit, pan } = input.consume();
    turn(camera, -look.x * LOOK_SENSITIVITY, -look.y * LOOK_SENSITIVITY);
    if (orbit.x || orbit.y) {
      const pitchBy = -orbit.y * ORBIT_SENSITIVITY;
      arm.current.applyQuaternion(turn(camera, -orbit.x * ORBIT_SENSITIVITY, pitchBy));
      // A ras de suelo deja de bajar.
      if (pitchBy > 0 && pivot.current.y + arm.current.y < bounds.min[1]) {
        arm.current.applyQuaternion(turn(camera, 0, -pitchBy));
      }
      // Acercarse en línea recta deja el punto agarrado en el mismo sitio de la pantalla.
      const part = reachable(pivot.current, arm.current, bounds);
      camera.position.copy(pivot.current).addScaledVector(arm.current, part);
    }
    if (pan.x || pan.y) {
      // A la distancia del punto agarrado, un píxel de ratón es un píxel de escena.
      const depth = pivot.current.clone().sub(camera.position).dot(forwardOf(camera));
      const { fov } = camera as PerspectiveCamera;
      const height = 2 * Math.max(depth, 0.5) * Math.tan(MathUtils.degToRad(fov / 2));
      camera.translateX((-pan.x * height) / size.height);
      camera.translateY((pan.y * height) / size.height);
      arm.current.copy(camera.position).sub(pivot.current);
    }

    const [right, up, back] = input.readMove();
    const target = new Vector3(right, 0, back).applyQuaternion(camera.quaternion);
    target.y += up;
    target.clampLength(0, 1).multiplyScalar(SPEED * (input.fast ? FAST_FACTOR : 1));
    velocity.current.lerp(target, dampFactor(12, delta));
    camera.position.addScaledVector(velocity.current, delta);
    camera.position.clamp(new Vector3(...bounds.min), new Vector3(...bounds.max));
  }, -1);

  return null;
}
