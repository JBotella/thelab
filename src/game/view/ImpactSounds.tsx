import { useFrame, useThree } from '@react-three/fiber';
import { distance } from '@/core/math';
import { sound, type Timbre } from '@/engine/audio/SoundEngine';
import type { GameRuntime } from '@/game/runtime/GameRuntime';

const TIMBRES: Readonly<Record<string, Timbre>> = {
  steel: 'metal',
  copper: 'metal',
  'circuit-board': 'plastic',
  wood: 'wood',
  plastic: 'plastic',
  'plastic-white': 'plastic',
  acrylic: 'plastic',
  glass: 'glass',
  foam: 'soft',
  rubber: 'soft',
  concrete: 'hard',
};

/** m/s de golpe con los que suena a todo volumen. */
const LOUD = 6;
/** m a los que un golpe se oye a la mitad. */
const HALF_DISTANCE = 4;
/** Más a la vez es ruido, y cuesta. */
const MAX_PER_FRAME = 6;

/** Los golpes de las piezas suenan según lo que son, lo fuerte que chocan y lo lejos que están. */
export function ImpactSounds({ runtime }: { runtime: GameRuntime }) {
  const camera = useThree((state) => state.camera);
  useFrame(() => {
    const impacts = runtime.takeImpacts();
    if (impacts.length === 0) return;
    const ear = camera.position.toArray();
    const loudest = impacts.sort((a, b) => b.speed - a.speed).slice(0, MAX_PER_FRAME);
    for (const { point, speed, materialId } of loudest) {
      const away = distance(ear, point) / HALF_DISTANCE;
      const level = Math.min(1, (speed - 1) / LOUD) / (1 + away * away);
      sound.impact(TIMBRES[materialId] ?? 'hard', level);
    }
  });
  return null;
}
