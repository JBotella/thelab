import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Object3D, type InstancedMesh } from 'three';
import { rulesOf } from '@/entities/simulation';
import { YARD, YARD_CENTER_X } from '@/game/level/dimensions';
import { useWorldStore } from '@/state/worldStore';

const STREAKS = 160;
/** Caja por la que pasan las rachas, en m: el patio. */
const [WIDTH, HEIGHT, FROM, TO] = [YARD.right - YARD.left - 2, 5, YARD.to, YARD.from];
/** Número entre 0 y 1 que siempre es el mismo para cada racha. */
const scatter = (i: number, salt: number) =>
  Math.abs(Math.sin(i * 12.9898 + salt * 78.233) * 43758.5) % 1;
const holder = new Object3D();

/** Rachas finas que se mueven a la velocidad del viento. */
export function WindView() {
  const { wind, air } = rulesOf(useWorldStore((state) => state.world.simulation));
  const ref = useRef<InstancedMesh>(null);
  const travelled = useRef(0);
  useFrame((_, dt) => {
    const mesh = ref.current;
    if (!mesh) return;
    travelled.current += wind * Math.min(dt, 0.1);
    const length = FROM - TO;
    for (let i = 0; i < STREAKS; i++) {
      const along = (scatter(i, 1) * length + travelled.current) % length;
      holder.position.set(
        YARD_CENTER_X + (scatter(i, 2) - 0.5) * WIDTH,
        0.3 + scatter(i, 3) * HEIGHT,
        FROM - along,
      );
      holder.scale.set(0.006, 0.006, 0.2 + wind * 0.05);
      holder.updateMatrix();
      mesh.setMatrixAt(i, holder.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  if (wind === 0 || air === 0) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, STREAKS]} frustumCulled={false}>
      <boxGeometry />
      <meshBasicMaterial color="#ffffff" transparent opacity={0.35} depthWrite={false} />
    </instancedMesh>
  );
}
