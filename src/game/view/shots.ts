import { Color, Vector3, type Matrix4 } from 'three';
import type { Timbre } from '@/engine/audio/SoundEngine';
import { effects } from '@/engine/rendering/effects';
import { useWorldStore } from '@/state/worldStore';
import type { Hit } from '@/systems/apparatus/ballistics';
import { TIMBRES } from './timbres';

// Lo que se ve y se oye de un disparo, sea de un cañón fijo o del que se lleva en la mano.

/** s que dura el fogonazo. */
const FLASH = 0.13;
const [POWDER, SPARK] = ['#aeb1b2', '#ffb050'].map((name) => new Color(name)) as [Color, Color];
export const MUZZLE = new Color('#ff8a2a');
/** Hacia dónde se abre el fogonazo por los lados, en vueltas. */
const SIDES = [0.05, 0.3, 0.55, 0.8] as const;
/** Bocanadas y chispas que deja cada disparo, y s que duran. */
const PUFFS = 14;
const SPARKS = 16;
export const LINGERS = 1.9;
const [place, way] = [new Vector3(), new Vector3()];
export const scatter = (i: number, seed: number) =>
  Math.abs((Math.sin(i * 127.1 + seed * 311.7) * 43758.5453) % 1);

const PLATE_TIMBRES: Readonly<Record<Exclude<Hit['on'], object>, Timbre>> = {
  metal: 'metal',
  soft: 'wood',
  brittle: 'glass',
  fabric: 'soft',
  gel: 'soft',
  wall: 'hard',
};
/** A qué suena aquello en lo que da. */
export function timbreOf({ on }: Hit): Timbre {
  if (typeof on === 'string') return PLATE_TIMBRES[on];
  const piece = useWorldStore.getState().world.entities[on.piece];
  return TIMBRES[piece?.materialId ?? ''] ?? 'hard';
}

/** El fogonazo, las chispas y el humo de un disparo, en la boca del cañón: sale hacia +X. */
export function drawShot(mouth: Matrix4, h: number, powder: number, shot: number, age: number) {
  // Con aire solo sale un soplo.
  const power = powder > 0 ? Math.min(2.2, 0.55 + Math.cbrt(powder * 1000) * 0.5) : 0;
  const at = (x: number, y: number, z: number) => place.set(x, y, z).applyMatrix4(mouth);
  const toward = (x: number, y: number, z: number) => way.set(x, y, z).transformDirection(mouth);
  const flash = power > 0 ? Math.max(0, 1 - age / FLASH) : 0;
  if (flash > 0) {
    const seed = (shot * 0.37) % 1;
    const open = 0.6 + (1 - flash) * 0.6;
    const look = { color: MUZZLE, opacity: flash ** 0.5, seed, worn: 0.9 };
    effects.puff(at(h * 0.12 * power, 0, 0), h * 0.42 * power * open, {
      ...look,
      glow: 1,
      worn: 0.2,
    });
    toward(1, 0, 0).multiplyScalar(h * 1.7 * power * open);
    effects.jet(at(0, 0, 0), way, h * 0.3 * power, look);
    for (const [i, side] of SIDES.entries()) {
      const turn = (side + shot * 0.13) * Math.PI * 2;
      toward(0.75, Math.cos(turn), Math.sin(turn)).multiplyScalar(h * 0.75 * power * open);
      effects.jet(at(0, 0, 0), way, h * 0.13 * power, { ...look, seed: seed + i * 0.21 });
    }
  }
  for (let i = 0; power > 0 && i < SPARKS; i++) {
    const life = 0.15 + scatter(i, shot + 1) * 0.3;
    if (age > life) continue;
    const turn = scatter(i, shot + 2) * Math.PI * 2;
    const wide = 0.08 + scatter(i, shot + 3) * 0.35;
    toward(1, Math.cos(turn) * wide, Math.sin(turn) * wide);
    const gone = h * power * (4 + scatter(i, shot + 4) * 9) * age;
    at(0, 0, 0).addScaledVector(way, gone);
    place.y -= 4 * age * age;
    way.multiplyScalar(h * 0.22);
    effects.streak(place, way, 0.0035, { color: SPARK, opacity: 1 - age / life });
  }
  const amount = power > 0 ? power : 0.4;
  for (let i = 0; i < PUFFS; i++) {
    const done = age / (LINGERS * (0.55 + scatter(i, shot + 5) * 0.45));
    if (done >= 1) continue;
    const turn = scatter(i, shot + 6) * Math.PI * 2;
    const gone = h * amount * (0.3 + scatter(i, shot + 7) * 2.6) * (1 - Math.exp(-age * 6));
    const wide = gone * 0.28 * scatter(i, shot + 8);
    at(gone, Math.cos(turn) * wide, Math.sin(turn) * wide).y += age * 0.09;
    effects.puff(place, h * amount * (0.12 + 0.42 * (1 - Math.exp(-done * 3))), {
      color: POWDER,
      opacity: (power > 0 ? 0.42 : 0.14) * Math.min(1, age * 20) * (1 - done),
      worn: done,
      seed: scatter(i, shot + 9),
    });
  }
}
