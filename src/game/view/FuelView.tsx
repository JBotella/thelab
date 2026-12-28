import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Mesh } from 'three';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';
import { FollowPiece } from './FollowPiece';

/** m que sobresale el líquido del fondo oscuro de la mirilla. */
const PROUD = 0.0015;

/** Mirilla con el nivel de la gasolina, y aviso cuando un motor se queda sin ella. */
function Gauge({ entity, runtime }: { entity: EntityRecord; runtime: GameRuntime }) {
  const { gauge, mouths } = getPart(entity.type).fuel!(entity.params);
  const level = useRef<Mesh>(null);
  const wasRunning = useRef(false);
  const { position, yaw, width, height } = gauge;

  useFrame(() => {
    const tank = runtime.fuelOf(entity);
    const bar = level.current;
    if (!bar || !tank) return;
    const share = Math.min(1, tank.litres / tank.capacity);
    bar.visible = share > 0.002;
    bar.scale.y = Math.max(share, 0.002);
    bar.position.y = (height * (share - 1)) / 2;
    const engine = runtime.engineOf(entity.id);
    // Si le ha reventado el depósito, ya lo cuenta la explosión.
    const isSpent = tank.litres <= 0 && !runtime.isBroken(entity.id);
    if (wasRunning.current && engine && !engine.running && isSpent) {
      useSessionStore.setState({
        notice: `${entity.name}: se ha quedado sin gasolina. Acerca un bidón y pulsa E.`,
      });
    }
    wasRunning.current = engine?.running ?? false;
  });

  return (
    <FollowPiece id={entity.id} runtime={runtime}>
      <group position={position} rotation={[0, yaw, 0]}>
        <mesh>
          <planeGeometry args={[width * 1.3, height * 1.06]} />
          <meshStandardMaterial color="#1b2023" roughness={0.4} />
        </mesh>
        <mesh ref={level} position={[0, 0, PROUD]}>
          <planeGeometry args={[width, height]} />
          <meshStandardMaterial
            color="#ffb42e"
            emissive="#ff9d1a"
            emissiveIntensity={0.35}
            roughness={0.25}
          />
        </mesh>
      </group>
      {mouths.map(({ id, position: at, size }) => (
        <mesh key={id} position={at}>
          <sphereGeometry args={[size, 16, 12]} />
          <meshStandardMaterial color="#b5651d" roughness={0.5} metalness={0.3} />
        </mesh>
      ))}
    </FollowPiece>
  );
}

export function FuelView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const tanks = useMemo(
    () => Object.values(entities).filter(({ type }) => getPart(type).fuel),
    [entities],
  );
  return tanks.map((entity) => <Gauge key={entity.id} entity={entity} runtime={runtime} />);
}
