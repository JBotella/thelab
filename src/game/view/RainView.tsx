import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Object3D, type InstancedMesh } from 'three';
import { RULE_LIMITS, rulesOf } from '@/entities/simulation';
import { weatherOf } from '@/entities/weather';
import { zoneAt } from '@/game/level/zones';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { windOf } from '@/systems/mechanics/wind';

const DROPS = 1600;
/** m/s a los que cae una gota grande. */
const FALL = 9;
/** Lado y altura, en m, de la caja de lluvia que acompaña a la cámara. */
const SIDE = 34;
const HEIGHT = 14;
const holder = new Object3D();

const wrap = (value: number, size: number) => ((value % size) + size) % size;
const scatter = (i: number, salt: number) =>
  Math.abs(Math.sin(i * 12.9898 + salt * 78.233) * 43758.5) % 1;

/** Gotas alrededor de la cámara, inclinadas por el viento. Bajo techo no llueve. */
export function RainView({ runtime }: { runtime: GameRuntime }) {
  const rules = rulesOf(useWorldStore((state) => state.world.simulation));
  const { rain } = weatherOf(rules);
  const ref = useRef<InstancedMesh>(null);
  const time = useRef(0);
  const drift = useRef({ x: 0, z: 0 });
  const count = Math.ceil(DROPS * Math.sqrt(rain / RULE_LIMITS.rain[1]));
  useFrame(({ camera }, delta) => {
    const mesh = ref.current;
    if (!mesh) return;
    time.current += Math.min(delta, 0.1);
    const { x: cx, z: cz } = camera.position;
    const { speed, turn } = runtime.breeze;
    const [vx, , vz] = windOf(speed, turn);
    drift.current.x += vx * Math.min(delta, 0.1);
    drift.current.z += vz * Math.min(delta, 0.1);
    const lean = Math.atan2(speed, FALL);
    holder.rotation.set(lean, turn, 0, 'YXZ');
    for (let i = 0; i < count; i++) {
      const pace = 0.85 + scatter(i, 4) * 0.3;
      const x = cx - SIDE / 2 + wrap(scatter(i, 1) * SIDE + drift.current.x * pace - cx, SIDE);
      const y = wrap(scatter(i, 2) * HEIGHT - FALL * pace * time.current, HEIGHT);
      const z = cz - SIDE / 2 + wrap(scatter(i, 3) * SIDE + drift.current.z * pace - cz, SIDE);
      holder.position.set(x, y, z);
      // Las que pasan pegadas a los ojos serían rayas enormes.
      const near = Math.hypot(x - cx, y - camera.position.y, z - cz) < 1.5;
      const falls = !near && zoneAt([x, y, z]) === 'yard';
      holder.scale.set(falls ? 0.008 : 0, falls ? 0.42 : 0, falls ? 0.008 : 0);
      holder.updateMatrix();
      mesh.setMatrixAt(i, holder.matrix);
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
  });
  if (rain === 0) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, DROPS]} frustumCulled={false}>
      <boxGeometry />
      <meshBasicMaterial color="#c9d8e2" transparent opacity={0.45} depthWrite={false} />
    </instancedMesh>
  );
}
