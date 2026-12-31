import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  CanvasTexture,
  SRGBColorSpace,
  type BufferGeometry,
  type Mesh,
  type MeshBasicMaterial,
} from 'three';
import { drawBalance } from '@/engine/rendering/balanceScreen';
import { drawPanel } from '@/engine/rendering/panelScreen';
import type { PanelModel } from '@/entities/apparatus';
import { getPart } from '@/entities/registry';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import type { ApparatusReading } from '@/systems/apparatus';
import { BackScreen } from './BackScreen';
import { FollowPiece } from './FollowPiece';

/** Píxeles de alto de una pantalla. */
const RESOLUTION = 200;
const FINE = 520;
const INTERVAL = 0.15;
/** m a partir de los que no se lee, y no se vuelve a dibujar. */
const READABLE = 9;

function Panel({
  panel: { position, width, height, tilt = 0, fine = false, both },
  read,
}: {
  panel: PanelModel;
  read: () => ApparatusReading | null;
}) {
  const ratio = width / height;
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    const resolution = fine ? FINE : RESOLUTION;
    canvas.height = resolution;
    canvas.width = Math.round(resolution * Math.min(6, Math.max(0.4, ratio)));
    drawPanel(canvas, null);
    const created = new CanvasTexture(canvas);
    created.colorSpace = SRGBColorSpace;
    return created;
  }, [ratio, fine]);
  useEffect(() => () => texture.dispose(), [texture]);
  const ref = useRef<Mesh<BufferGeometry, MeshBasicMaterial>>(null);
  const wait = useRef(0);
  const drawn = useRef('');
  useFrame(({ camera }, delta) => {
    wait.current += delta;
    const mesh = ref.current;
    if (wait.current < INTERVAL || !mesh) return;
    wait.current = 0;
    const { x, y, z } = camera.position;
    const [ox, oy, oz] = mesh.matrixWorld.elements.slice(12, 15) as [number, number, number];
    if (drawn.current && Math.hypot(x - ox, y - oy, z - oz) > READABLE) return;
    const reading = read();
    const text = JSON.stringify(reading);
    const image = mesh.material.map;
    if (!image || text === drawn.current) return;
    drawn.current = text;
    const canvas = image.image as HTMLCanvasElement;
    if (reading?.balance) drawBalance(canvas, reading);
    else drawPanel(canvas, reading);
    image.needsUpdate = true;
  });
  return (
    <>
      <mesh ref={ref} position={position} rotation={[-tilt, 0, 0]}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      {both && <BackScreen {...{ position, width, height, texture }} />}
    </>
  );
}

/** Las pantallas de los aparatos. */
export function ApparatusView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const shown = useMemo(
    () => Object.values(entities).filter(({ type }) => getPart(type).panel),
    [entities],
  );
  return shown.map(({ id, type, params }) => (
    <FollowPiece key={id} id={id} runtime={runtime}>
      <Panel panel={getPart(type).panel!(params)} read={() => runtime.gaugeOf(id)} />
    </FollowPiece>
  ));
}
