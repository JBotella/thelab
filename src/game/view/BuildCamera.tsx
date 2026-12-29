import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Euler, MathUtils, Quaternion, Vector3, type Camera, type PerspectiveCamera } from 'three';
import { centerOf, unionBounds } from '@/core/geometry';
import { clamp, dampFactor, subtract, type Vec3 } from '@/core/math';
import { moveInZones, nearestInZones, reachInZones } from '@/core/zones';
import { entityBounds } from '@/editor/transform';
import { BuildCameraInput } from '@/game/input/BuildCameraInput';
import type { Level } from '@/game/level/types';
import { floorUnder } from '@/game/level/zones';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useEditorStore } from '@/state/editorStore';
import { useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';
import { Aim } from './Aim';
import { useSettingsStore } from '@/state/settingsStore';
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
/** Algo desde arriba, para distinguir lo que hay en el suelo. */
const SHOWING_PITCH = -0.4;

const forwardOf = (camera: Camera) => camera.getWorldDirection(new Vector3());

/** Gira la vista y devuelve el giro aplicado. */
function turn(camera: Camera, yawBy: number, pitchBy: number): Quaternion {
  const before = camera.quaternion.clone();
  const { x: pitch, y: yaw } = new Euler().setFromQuaternion(before, 'YXZ');
  camera.rotation.set(clamp(pitch + pitchBy, -MAX_PITCH, MAX_PITCH), yaw + yawBy, 0, 'YXZ');
  return new Quaternion().multiplyQuaternions(camera.quaternion, before.invert());
}

/** Cámara libre del modo construcción. Parte de donde estuviera la vista y no atraviesa las paredes. */
export function BuildCamera({ level, runtime }: { level: Level; runtime: GameRuntime }) {
  const zones = level.cameraZones;
  const surface = useSurface();
  const get = useThree((state) => state.get);
  const inputRef = useRef<BuildCameraInput | null>(null);
  const velocity = useRef(new Vector3());
  /** Centro de la órbita y referencia del desplazamiento. */
  const pivot = useRef(new Vector3());
  /** De ahí a la cámara mientras se orbita, aunque una pared obligue a acercarse. */
  const arm = useRef(new Vector3());
  /** Dónde estaba en el frame anterior, siempre dentro de los límites. */
  const last = useRef<Vec3 | null>(null);

  useEffect(() => {
    const camera = () => get().camera;
    const aim = new Aim(surface, camera, runtime, level);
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

    const frame = () => {
      const { framing } = useEditorStore.getState();
      if (!framing) return;
      useEditorStore.setState({ framing: null });
      const { entities } = useWorldStore.getState().world;
      const framed = framing.ids.flatMap((id) => entities[id] ?? []);
      if (framed.length === 0) return;
      let box = unionBounds(
        framed.map((entity) =>
          entityBounds({ ...entity, transform: runtime.poseOf(entity.id) ?? entity.transform }),
        ),
      );
      if (framing.yaw !== undefined) {
        camera().rotation.set(SHOWING_PITCH, framing.yaw, 0, 'YXZ');
        box = { min: [box.min[0], floorUnder(centerOf(box)), box.min[2]], max: box.max };
      }
      const distance = Math.hypot(...subtract(box.max, box.min)) * 1.1 + 0.4;
      const { position } = camera();
      position.set(...centerOf(box)).addScaledVector(forwardOf(camera()), -distance);
      // Lo encuadrado puede estar al otro lado de una pared.
      last.current = null;
    };
    // Puede haberse pedido antes de entrar a construir.
    frame();
    const unsubscribe = useEditorStore.subscribe(({ framing }) => {
      if (framing) frame();
    });
    const unsubscribeSession = useSessionStore.subscribe(({ returns, destination }, previous) => {
      if (returns === previous.returns) return;
      camera().position.set(...runtime.eye);
      const { yaw, pitch } = destination ?? level.spawn;
      camera().rotation.set(pitch, yaw, 0, 'YXZ');
      velocity.current.set(0, 0, 0);
      last.current = null;
    });
    return () => {
      unsubscribeSession();
      unsubscribe();
      input.dispose();
      inputRef.current = null;
    };
  }, [surface, get, runtime, level]);

  useFrame(({ camera, size }, delta) => {
    const input = inputRef.current;
    if (!input) return;
    const start = last.current ?? nearestInZones(camera.position.toArray(), zones);
    const { look, orbit, pan } = input.consume();
    const { mouseSensitivity, invertY } = useSettingsStore.getState();
    const [lookBy, orbitBy] = [LOOK_SENSITIVITY, ORBIT_SENSITIVITY].map(
      (n) => n * mouseSensitivity,
    );
    const vertical = invertY ? -1 : 1;
    turn(camera, -look.x * lookBy!, -look.y * lookBy! * vertical);
    if (orbit.x || orbit.y) {
      const pitchBy = -orbit.y * orbitBy! * vertical;
      arm.current.applyQuaternion(turn(camera, -orbit.x * orbitBy!, pitchBy));
      // A ras de suelo deja de bajar.
      if (
        pitchBy > 0 &&
        pivot.current.y + arm.current.y < floorUnder(pivot.current.toArray()) + zones[0]!.min[1]
      ) {
        arm.current.applyQuaternion(turn(camera, 0, -pitchBy));
      }
      // Acercarse en línea recta deja el punto agarrado en el mismo sitio de la pantalla.
      const part = reachInZones(pivot.current.toArray(), arm.current.toArray(), zones);
      camera.position.copy(pivot.current).addScaledVector(arm.current, part ?? 1);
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
    last.current = moveInZones(start, camera.position.toArray(), zones);
    camera.position.set(...last.current);
  }, -1);

  return null;
}
