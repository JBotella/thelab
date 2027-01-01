import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { Vec3 } from '@/core/math';
import { sound } from '@/engine/audio/SoundEngine';
import { CLOUD, CLOUD_SCREEN, watchesCloud } from '@/game/level/cloudRoom';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useCloud } from '@/state/cloud';
import { isExploring, useSessionStore } from '@/state/sessionStore';
import { CloudPicture } from './cloudPicture';
import { heardAt } from './heardAt';

/** s entre imágenes: subir la textura cuesta, y la niebla va despacio. */
const INTERVAL = 1 / 24;
const HERE: Vec3 = [CLOUD.x, CLOUD.y, CLOUD.z];

/** El fondo de la cámara de niebla, pintado en un lienzo que se ve también en la pared. */
export function CloudView({ runtime }: { runtime: GameRuntime }) {
  const picture = useMemo(() => new CloudPicture(), []);
  useEffect(() => () => picture.dispose(), [picture]);
  const wait = useRef(0);
  const clicks = useRef(0);

  useFrame(({ camera }, delta) => {
    const { cloud } = runtime;
    const near = watchesCloud(runtime.eye);
    const shown = useCloud.getState();
    if (near !== shown.isNear) useCloud.setState({ isNear: near });

    const fresh = Math.min(3, cloud.clicks - clicks.current);
    clicks.current = cloud.clicks;
    const session = useSessionStore.getState();
    if (near && (isExploring(session) || session.mode === 'build')) {
      const { away } = heardAt(HERE, camera.position.toArray());
      for (let i = 0; i < fresh; i++) sound.click(0.8 / (1 + (away / 2) ** 2));
    }

    wait.current += delta;
    if (!near || wait.current < INTERVAL) return;
    const passed = Math.min(0.2, wait.current);
    wait.current = 0;
    const { source, shield, hasMagnet, elapsed, measured } = cloud;
    useCloud.setState({ source, shield, hasMagnet, elapsed, measured });

    picture.draw(cloud, passed);
  });

  const { x, y, z, wide, deep } = CLOUD;
  return (
    <>
      <mesh position={[x, y, z]} rotation={[-Math.PI / 2, 0, Math.PI]}>
        <planeGeometry args={[wide, deep]} />
        <meshBasicMaterial map={picture.texture} toneMapped={false} />
      </mesh>
      <mesh position={[CLOUD_SCREEN.x, CLOUD_SCREEN.y, CLOUD_SCREEN.z]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[CLOUD_SCREEN.wide, CLOUD_SCREEN.high]} />
        <meshBasicMaterial map={picture.texture} toneMapped={false} />
      </mesh>
    </>
  );
}
