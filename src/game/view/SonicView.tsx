import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  ConeGeometry,
  DoubleSide,
  NormalBlending,
  ShaderMaterial,
  Vector3,
  type Group,
  type Mesh,
} from 'three';
import { sound } from '@/engine/audio/SoundEngine';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';
import { machAngle, SonicBooms, vaporAt } from '@/systems/vehicles/sonic';

/** Cuántos se dibujan a la vez. */
const SHOWN = 4;
/** Mach desde el que se siguen. */
const WATCHED = 0.9;
/** m a los que un estampido se oye a la mitad. */
const HEARD = 600;
/** Largo de la onda que se ve, en veces el tamaño de lo que corre. */
const LONG = 7;
const UP = new Vector3(0, 1, 0);
const along = new Vector3();

/** Cono abierto con la punta en el origen, hacia +Y, y de 1 de alto y de radio. */
const cone = new ConeGeometry(1, 1, 48, 12, true).translate(0, -0.5, 0);

const createMist = (isShock: boolean) =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: isShock ? AdditiveBlending : NormalBlending,
    uniforms: { strength: { value: 0 }, time: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 at;
      void main() {
        at = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: isShock
      ? /* glsl */ `
      varying vec2 at;
      uniform float strength;
      void main() {
        // Fina, y se pierde hacia atrás.
        gl_FragColor = vec4(vec3(0.85, 0.93, 1.0), strength * pow(at.y, 2.5) * 0.3);
      }`
      : /* glsl */ `
      varying vec2 at;
      uniform float strength;
      uniform float time;
      void main() {
        // Jirones que giran despacio, densos en el borde de atrás y deshechos en la punta.
        float turn = at.x * 6.2832;
        float wisp = 0.72 + 0.16 * sin(turn * 7.0 + time * 23.0 + at.y * 9.0)
          + 0.12 * sin(turn * 17.0 - time * 31.0);
        float edge = smoothstep(0.0, 0.1, at.y) * (1.0 - smoothstep(0.25, 0.95, at.y));
        gl_FragColor = vec4(vec3(0.96, 0.98, 1.0), strength * edge * wisp * 0.8);
      }`,
  });

/** Lo que pasa al romper la barrera del sonido: la niebla, la onda de choque y el estampido. */
export function SonicView({ runtime }: { runtime: GameRuntime }) {
  const groups = useRef<(Group | null)[]>([]);
  const booms = useMemo(() => new SonicBooms(), []);
  const mists = useMemo(
    () => Array.from({ length: SHOWN }, () => [createMist(false), createMist(true)] as const),
    [],
  );
  useFrame(({ camera, clock }, delta) => {
    const speedOfSound = runtime.soundSpeed;
    const movers = speedOfSound === null ? [] : runtime.fastMovers(speedOfSound * WATCHED);
    // Mirando desde fuera, la cámara viaja con ella: como a quien va dentro, el estampido no le llega.
    const isChasing = useSessionStore.getState().chasing !== null;
    const ear = isChasing ? runtime.eye : camera.position.toArray();
    const { booms: heard, broke } = booms.step(
      Math.min(delta, 0.1),
      movers,
      ear,
      speedOfSound ?? 1,
    );
    if (!isChasing) for (const { away } of heard) sound.boom(1 / (1 + away / HEARD));
    if (broke.length > 0) {
      const name = useWorldStore.getState().world.entities[broke[0]!]?.name;
      if (name)
        useSessionStore.setState({ notice: `${name}: ¡ha roto la barrera del sonido! Mach 1.` });
    }
    groups.current.forEach((group, i) => {
      const mover = movers[i];
      if (!group) return;
      group.visible = mover !== undefined;
      if (!mover || speedOfSound === null) return;
      const speed = Math.hypot(...mover.velocity);
      const mach = speed / speedOfSound;
      group.position.set(...mover.position);
      group.quaternion.setFromUnitVectors(UP, along.set(...mover.velocity).divideScalar(speed));
      const [vapor, shock] = group.children as Mesh[];
      const [mist, wave] = mists[i]!;
      const { reach } = mover;
      // Quien va dentro la ve alrededor, más tenue.
      const isInside = camera.position.distanceTo(group.position) < reach * 2;
      mist.uniforms.strength!.value = vaporAt(mach) * (isInside ? 0.45 : 1);
      mist.uniforms.time!.value = clock.elapsedTime;
      vapor!.visible = vaporAt(mach) > 0;
      vapor!.position.y = reach * 0.9;
      vapor!.scale.set(reach * 3.4, reach * 2.6, reach * 3.4);
      wave.uniforms.strength!.value = Math.min(1, (mach - 1) * 12);
      shock!.visible = mach > 1 && !isInside;
      shock!.position.y = reach;
      const wide = Math.min(LONG, Math.tan(machAngle(Math.max(mach, 1.001))) * LONG);
      const deep = wide / Math.tan(machAngle(Math.max(mach, 1.001)));
      shock!.scale.set(reach * wide, reach * deep, reach * wide);
    });
  });
  return mists.map(([mist, wave], i) => (
    <group key={i} ref={(group) => void (groups.current[i] = group)} visible={false}>
      <mesh geometry={cone} material={mist} frustumCulled={false} />
      <mesh geometry={cone} material={wave} frustumCulled={false} />
    </group>
  ));
}
