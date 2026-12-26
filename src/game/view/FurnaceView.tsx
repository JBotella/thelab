import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  BackSide,
  BoxGeometry,
  Float32BufferAttribute,
  type Mesh,
  type MeshBasicMaterial,
} from 'three';
import { glowAt } from '@/engine/rendering/glow';
import type { EntityRecord } from '@/entities/types';
import { furnaceOf } from '@/game/runtime/Heat';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { FollowPiece } from './FollowPiece';

/** m que se separa de las paredes, para no parpadear con ellas. */
const GAP = 0.0015;

/** Luz de cada cara de la cámara (x, x, suelo, techo, z, fondo): todas iguales, no se vería el hueco. */
const SHADES = [0.62, 0.5, 0.42, 1, 1, 0.8];

/** Caja con cada cara de un tono. */
function chamberGeometry(size: readonly [number, number, number]): BoxGeometry {
  const geometry = new BoxGeometry(...size);
  const shades = SHADES.flatMap((shade) => Array<number>(12).fill(shade));
  geometry.setAttribute('color', new Float32BufferAttribute(shades, 3));
  return geometry;
}

/** Las paredes de la cámara, al rojo. Se dibujan por dentro: la boca queda abierta. */
function Chamber({ entity, runtime }: { entity: EntityRecord; runtime: GameRuntime }) {
  const { min, max } = furnaceOf(entity)!.chamber;
  const ref = useRef<Mesh>(null);
  const geometry = useMemo(() => {
    const model = furnaceOf(entity)!.chamber;
    const [w, h, d] = model.max.map((n, i) => n - model.min[i]! - GAP * 2);
    return chamberGeometry([w!, h!, d!]);
  }, [entity]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(() => {
    const mesh = ref.current;
    const furnace = runtime.furnaceOf(entity);
    if (!mesh || !furnace) return;
    const glow = glowAt(furnace.celsius);
    mesh.visible = glow !== null;
    if (!glow) return;
    const material = mesh.material as MeshBasicMaterial;
    const strength = Math.min(1, glow.strength);
    material.color.setRGB(...glow.color).multiplyScalar(0.4 + strength * 0.6);
    material.opacity = Math.min(1, 0.3 + strength);
  });
  const center = max.map((n, i) => (n + min[i]!) / 2) as [number, number, number];
  return (
    <FollowPiece id={entity.id} runtime={runtime}>
      <mesh ref={ref} geometry={geometry} position={center} visible={false}>
        <meshBasicMaterial side={BackSide} transparent vertexColors />
      </mesh>
    </FollowPiece>
  );
}

export function FurnaceView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const furnaces = useMemo(() => Object.values(entities).filter(furnaceOf), [entities]);
  return furnaces.map((entity) => <Chamber key={entity.id} entity={entity} runtime={runtime} />);
}
