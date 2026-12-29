import type { Level } from '@/game/level/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { DoorView } from './DoorView';
import { GateView } from './GateView';
import { ShapesMesh } from './ShapesMesh';
import { SignView } from './SignView';
import { useShapesGeometry } from './useShapesGeometry';
import type { PlacedShape } from '@/core/shapes';
import { isLightOn, rulesOf, type LightZone } from '@/entities/simulation';
import { weatherOf } from '@/entities/weather';
import { getMaterial } from '@/materials/catalog';
import { useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';

/** Luminarias de una zona: brillan o quedan grises con su interruptor. */
function LampsView({ zone, shapes }: { zone: LightZone; shapes: readonly PlacedShape[] }) {
  const geometry = useShapesGeometry(shapes);
  const { color, emissiveIntensity } = getMaterial('lab-lamp').visual;
  const on = useWorldStore(({ world }) => {
    const rules = rulesOf(world.simulation);
    return isLightOn(rules.lights, zone, weatherOf(rules).dark);
  });
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial
        color={on ? color : '#b9b6ae'}
        emissive={color}
        emissiveIntensity={on ? emissiveIntensity : 0}
      />
    </mesh>
  );
}

export function LevelView({ level, runtime }: { level: Level; runtime: GameRuntime }) {
  const taken = useSessionStore((state) => state.taken);
  return (
    <>
      {level.pieces.map(({ materialId, solid, zone, tool, shapes }) =>
        zone ? (
          <LampsView key={zone} zone={zone} shapes={shapes} />
        ) : (
          // Lo que se lleva en la mano no está en su soporte.
          <group key={`${materialId}:${solid}:${tool}`} visible={!tool || tool !== taken}>
            <ShapesMesh shapes={shapes} materialId={materialId} />
          </group>
        ),
      )}
      {level.signs.map((sign) => (
        <SignView key={sign.position.join()} sign={sign} />
      ))}
      <DoorView door={level.door} runtime={runtime} />
      <GateView gate={level.gate} runtime={runtime} />
    </>
  );
}
