import { useFrame } from '@react-three/fiber';
import { effects } from '@/engine/rendering/effects';

/** El humo, el vapor y el fuego. Va la última: dibuja lo que las demás han añadido. */
export function EffectsView() {
  useFrame(({ camera, clock }) => effects.flush(camera, clock.elapsedTime));
  return <primitive object={effects.mesh} />;
}
