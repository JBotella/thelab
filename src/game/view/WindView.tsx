import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Object3D, type Group, type InstancedMesh } from 'three';
import { dampFactor } from '@/core/math';
import { rulesOf } from '@/entities/simulation';
import { WINDSOCK, YARD, YARD_CENTER_X } from '@/game/level/dimensions';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { getMaterial } from '@/materials/catalog';
import { useWorldStore } from '@/state/worldStore';
import { windOf } from '@/systems/mechanics/wind';

const STREAKS = 160;
/** Caja por la que pasan las rachas, en m: el patio. */
const [WIDTH, HEIGHT, FROM, TO] = [YARD.right - YARD.left - 2, 5, YARD.to, YARD.from];
/** Número entre 0 y 1 que siempre es el mismo para cada racha. */
const scatter = (i: number, salt: number) =>
  Math.abs(Math.sin(i * 12.9898 + salt * 78.233) * 43758.5) % 1;
const wrap = (value: number, size: number) => ((value % size) + size) % size;
const holder = new Object3D();

/** Aros de la manga, y m/s con los que se pone del todo tiesa. */
const RINGS = 4;
const RING = 0.35;
const STIFF = 8;

/** La manga del patio: señala hacia dónde sopla, y cuelga más cuanto menos. */
function Windsock({ runtime }: { runtime: GameRuntime }) {
  const sock = useRef<Group>(null);
  const time = useRef(0);
  useFrame((_, delta) => {
    if (!sock.current) return;
    const { speed, turn } = runtime.breeze;
    const part = dampFactor(3, Math.min(delta, 0.1));
    time.current += Math.min(delta, 0.1);
    const { rotation } = sock.current;
    // Aletea un poco, y más cuanto más sopla.
    const flap = 0.004 * speed * Math.sin(time.current * 9);
    rotation.y += (turn + flap - rotation.y) * part;
    const droop = 1.35 * (1 - Math.min(1, speed / STIFF)) ** 1.5;
    rotation.x += (-droop - rotation.x) * part;
  });
  return (
    <group ref={sock} position={WINDSOCK} rotation-order="YXZ">
      {Array.from({ length: RINGS }, (_, i) => (
        <mesh key={i} position={[0, 0, -0.25 - i * RING]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.2 - i * 0.03, 0.17 - i * 0.03, RING, 20]} />
          <meshStandardMaterial {...getMaterial(i % 2 ? 'lab-white' : 'lab-safety').visual} />
        </mesh>
      ))}
    </group>
  );
}

/** Rachas finas que se mueven con el viento. */
function Streaks({ runtime }: { runtime: GameRuntime }) {
  const ref = useRef<InstancedMesh>(null);
  const travelled = useRef({ x: 0, z: 0 });
  useFrame((_, dt) => {
    const mesh = ref.current;
    if (!mesh) return;
    const { speed, turn } = runtime.breeze;
    const [vx, , vz] = windOf(speed, turn);
    const past = travelled.current;
    past.x += vx * Math.min(dt, 0.1);
    past.z += vz * Math.min(dt, 0.1);
    for (let i = 0; i < STREAKS; i++) {
      holder.position.set(
        YARD_CENTER_X - WIDTH / 2 + wrap(scatter(i, 2) * WIDTH + past.x, WIDTH),
        0.3 + scatter(i, 3) * HEIGHT,
        TO + wrap(scatter(i, 1) * (FROM - TO) + past.z, FROM - TO),
      );
      holder.rotation.y = turn;
      holder.scale.set(0.006, 0.006, 0.2 + speed * 0.05);
      holder.updateMatrix();
      mesh.setMatrixAt(i, holder.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, STREAKS]} frustumCulled={false}>
      <boxGeometry />
      <meshBasicMaterial color="#ffffff" transparent opacity={0.35} depthWrite={false} />
    </instancedMesh>
  );
}

/** Lo que deja ver el viento en el patio. */
export function WindView({ runtime }: { runtime: GameRuntime }) {
  const { wind, air } = rulesOf(useWorldStore((state) => state.world.simulation));
  return (
    <>
      <Windsock runtime={runtime} />
      {wind > 0 && air > 0 && <Streaks runtime={runtime} />}
    </>
  );
}
