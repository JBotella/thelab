import { MeshBasicMaterial } from 'three';
import type { Level } from '@/game/level/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { DoorView } from './DoorView';
import { GateView } from './GateView';
import { RoundDoorView } from './RoundDoorView';
import { ShapesMesh } from './ShapesMesh';
import { SignView } from './SignView';
import { useShapesGeometry } from './useShapesGeometry';
import type { PlacedShape } from '@/core/shapes';
import { isLightOn, type LightZone } from '@/entities/simulation';
import { weatherOf } from '@/entities/weather';
import { getMaterial } from '@/materials/catalog';
import { useSessionStore } from '@/state/sessionStore';
import { useRulesNow } from '@/state/daylight';

/** El terreno, lo último: lo que tapan los edificios ya no se calcula. */
const LAST: ReadonlySet<string> = new Set(['lab-grass', 'lab-asphalt']);

/** No pinta nada: solo apunta a qué distancia queda. */
const DEPTH = new MeshBasicMaterial({ colorWrite: false });
/** Antes que nada, también que el cielo. */
const FIRST = -10;

/** Luminarias de una zona: brillan o quedan grises con su interruptor. */
function LampsView({ zone, shapes }: { zone: LightZone; shapes: readonly PlacedShape[] }) {
  const geometry = useShapesGeometry(shapes);
  const { color, emissiveIntensity } = getMaterial('lab-lamp').visual;
  const rules = useRulesNow();
  const on = isLightOn(rules.lights, zone, weatherOf(rules).dark);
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

/**
 * El edificio se dibuja dos veces: la primera, sin pintar, para saber qué queda delante. Así no se
 * calcula la luz de lo que tapa una pared, que era más de la mitad del trabajo.
 */
function DepthView({ shapes }: { shapes: readonly PlacedShape[] }) {
  return <mesh geometry={useShapesGeometry(shapes)} material={DEPTH} renderOrder={FIRST} />;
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
            <ShapesMesh
              shapes={shapes}
              materialId={materialId}
              order={LAST.has(materialId) ? 1 : 0}
            />
          </group>
        ),
      )}
      {level.pieces.map(
        ({ materialId, solid, zone, tool, shapes }) =>
          // Lo transparente no tapa, y lo que se lleva en la mano no siempre está.
          !zone &&
          !tool &&
          getMaterial(materialId).visual.opacity === undefined && (
            <DepthView key={`${materialId}:${solid}`} shapes={shapes} />
          ),
      )}
      {level.signs.map((sign) => (
        <SignView key={sign.position.join()} sign={sign} />
      ))}
      <DoorView door={level.door} runtime={runtime} />
      <GateView gate={level.gate} runtime={runtime} />
      <RoundDoorView runtime={runtime} />
    </>
  );
}
