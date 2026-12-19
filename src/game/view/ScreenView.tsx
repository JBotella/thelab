import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  CanvasTexture,
  SRGBColorSpace,
  type BufferGeometry,
  type Mesh,
  type MeshBasicMaterial,
} from 'three';
import { drawScope } from '@/engine/rendering/scopeScreen';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { FollowPiece } from './FollowPiece';

/** Píxeles de alto de una pantalla. */
const RESOLUTION = 256;
const INTERVAL = 1 / 20;

interface ScreenProps {
  entity: EntityRecord;
  runtime: GameRuntime;
}

function Screen({ entity, runtime }: ScreenProps) {
  const { position, width, height } = getPart(entity.type).screen!(entity.params);
  const ratio = width / height;
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.height = RESOLUTION;
    canvas.width = Math.round(RESOLUTION * Math.min(4, Math.max(0.25, ratio)));
    drawScope(canvas, null);
    const created = new CanvasTexture(canvas);
    created.colorSpace = SRGBColorSpace;
    return created;
  }, [ratio]);
  useEffect(() => () => texture.dispose(), [texture]);

  const ref = useRef<Mesh<BufferGeometry, MeshBasicMaterial>>(null);
  const wait = useRef(0);
  const lit = useRef(false);
  useFrame((_, delta) => {
    wait.current += delta;
    if (wait.current < INTERVAL) return;
    wait.current = 0;
    const waves = runtime.readingOf(entity.id)?.waves ?? null;
    // Apagada no cambia: no hace falta volver a enviarla a la gráfica.
    if (!waves && !lit.current) return;
    const image = ref.current?.material.map;
    if (!image) return;
    lit.current = waves !== null;
    drawScope(image.image as HTMLCanvasElement, waves);
    image.needsUpdate = true;
  });
  return (
    <FollowPiece id={entity.id} runtime={runtime}>
      <mesh ref={ref} position={position}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </FollowPiece>
  );
}

/** Pantallas de los osciloscopios. */
export function ScreenView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const screens = useMemo(
    () => Object.values(entities).filter(({ type }) => getPart(type).screen),
    [entities],
  );
  return screens.map((entity) => <Screen key={entity.id} entity={entity} runtime={runtime} />);
}
