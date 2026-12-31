import { describe, expect, it } from 'vitest';
import { knock, type Knock } from './wooden';

const RATE = 48_000;
const KINDS: readonly Knock[] = ['latch', 'whip', 'thud', 'clonk', 'ratchet'];
/** Hz: lo agudo que es, por lo que cambia de una muestra a la siguiente. */
const pitch = (samples: Float32Array) => {
  let [steps, whole] = [0, 0];
  for (let i = 1; i < samples.length; i++) {
    steps += (samples[i]! - samples[i - 1]!) ** 2;
    whole += samples[i]! ** 2;
  }
  return (Math.sqrt(steps / whole) * RATE) / (2 * Math.PI);
};

describe('sonidos de la catapulta', () => {
  it('ninguno satura, se queda mudo ni acaba en un chasquido', () => {
    for (const kind of KINDS) {
      const samples = knock(RATE, kind);
      const peak = samples.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
      expect(samples.every(Number.isFinite), kind).toBe(true);
      expect(peak, kind).toBeGreaterThan(0.6);
      expect(peak, kind).toBeLessThanOrEqual(1);
      expect(Math.abs(samples.at(-1)!), kind).toBeLessThan(0.01);
    }
  });

  it('el golpe contra el suelo es grave, y el latigazo, agudo', () => {
    const [thud, clonk, whip] = [
      pitch(knock(RATE, 'thud')),
      pitch(knock(RATE, 'clonk')),
      pitch(knock(RATE, 'whip')),
    ];
    expect(thud).toBeLessThan(400);
    expect(clonk).toBeLessThan(700);
    expect(whip).toBeGreaterThan(800);
    // Agudo, pero sin llegar a molestar.
    expect(whip).toBeLessThan(5000);
  });
});
