import type { Timbre } from '@/engine/audio/SoundEngine';

/** A qué suena cada material. */
export const TIMBRES: Readonly<Record<string, Timbre>> = {
  steel: 'metal',
  copper: 'metal',
  'circuit-board': 'plastic',
  wood: 'wood',
  plastic: 'plastic',
  'plastic-white': 'plastic',
  acrylic: 'plastic',
  glass: 'glass',
  foam: 'soft',
  'ballistic-gel': 'soft',
  rubber: 'soft',
  concrete: 'hard',
};
