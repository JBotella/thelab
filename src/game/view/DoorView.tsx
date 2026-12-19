import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Matrix4, type InstancedMesh, type Mesh } from 'three';
import { IDENTITY_TRANSFORM } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import type { RollerDoor } from '@/game/level/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useSessionStore } from '@/state/sessionStore';
import { useMaterialLibrary } from './MaterialLibraryContext';
import { useShapesGeometry } from './useShapesGeometry';

const SLAT = 0.1;
/** Refuerzo inferior. */
const EDGE = 0.12;

const placedBox = (width: number, height: number, depth: number): PlacedShape => ({
  shape: { kind: 'box', width, height, depth },
  ...IDENTITY_TRANSFORM,
});

/** Persiana de lamas. Las que suben más allá del hueco quedan dentro del tambor. */
export function DoorView({ door, runtime }: { door: RollerDoor; runtime: GameRuntime }) {
  const materials = useMaterialLibrary();
  const slatsRef = useRef<InstancedMesh>(null);
  const edgeRef = useRef<Mesh>(null);
  const drawn = useRef<number | null>(null);
  const { x, z, height, thickness } = door;
  const width = door.width - 0.02;
  const count = Math.ceil((height - EDGE) / SLAT);
  // Cada lama es más fina por los bordes: se ven las juntas, pero no lo que hay detrás.
  const slat = useMemo(
    () => [placedBox(width, SLAT * 0.86, thickness * 0.5), placedBox(width, SLAT, thickness * 0.2)],
    [width, thickness],
  );
  const geometry = useShapesGeometry(slat);

  useFrame(() => {
    const { open } = runtime.door;
    // La mueve algo distinto del jugador: un mecanismo, o ella misma al encontrar un obstáculo.
    if (open !== useSessionStore.getState().doorOpen) useSessionStore.setState({ doorOpen: open });
    if (runtime.door.takeObstructed()) {
      useSessionStore.setState({ notice: 'Hay algo debajo de la persiana: no puede cerrarse.' });
    }

    const lift = runtime.doorLift;
    const [slats, edge] = [slatsRef.current, edgeRef.current];
    if (lift === drawn.current || !slats || !edge) return;
    drawn.current = lift;
    edge.position.y = Math.min(lift + EDGE / 2, height + EDGE / 2);
    const matrix = new Matrix4();
    for (let i = 0; i < count; i++) {
      const y = Math.min(lift + EDGE + (i + 0.5) * SLAT, height + 0.25);
      slats.setMatrixAt(i, matrix.makeTranslation(0, y, 0));
    }
    slats.instanceMatrix.needsUpdate = true;
  });

  return (
    <group position={[x, 0, z]}>
      <instancedMesh
        ref={slatsRef}
        args={[geometry, undefined, count]}
        material={materials.get('steel')}
        // Su caja envolvente cambia al moverse y siempre es pequeña.
        frustumCulled={false}
        castShadow
        receiveShadow
      ></instancedMesh>
      <mesh ref={edgeRef} material={materials.get('lab-safety')} castShadow receiveShadow>
        <boxGeometry args={[width, EDGE, thickness]} />
      </mesh>
    </group>
  );
}
