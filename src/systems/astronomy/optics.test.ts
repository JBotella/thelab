import { describe, expect, it } from 'vitest';
import { adviceOf, MODELS, opticsOf, TUBES, type Rig } from './optics';

const model = (name: string) => MODELS.find((one) => one.name.includes(name))!.rig;
const DOBSON = model('200/1200');

describe('óptica del telescopio', () => {
  it('un 200/1200 con un ocular de 25 mm da lo que dicen los catálogos', () => {
    const optics = opticsOf(DOBSON);
    expect(optics.power).toBe(48);
    expect(optics.ratio).toBe(6);
    expect((optics.field * 2 * 180) / Math.PI).toBeCloseTo(52 / 48, 2);
    expect(optics.pupil).toBeCloseTo(4.17, 2);
    expect(optics.finest).toBeCloseTo(0.58, 2);
    expect(optics.useful).toBe(400);
    expect(optics.faintest).toBeGreaterThan(13);
    expect(optics.faintest).toBeLessThan(14);
  });

  it('más abertura: más detalle y estrellas más débiles', () => {
    const [small, big] = [opticsOf(model('70/700')), opticsOf(model('400/1800'))];
    expect(big.finest).toBeLessThan(small.finest);
    expect(big.faintest).toBeGreaterThan(small.faintest + 3);
  });

  it('la Barlow dobla el aumento y deja la imagen cuatro veces más oscura', () => {
    const [plain, doubled] = [opticsOf(DOBSON), opticsOf({ ...DOBSON, barlow: 2 })];
    expect(doubled.power).toBe(plain.power * 2);
    expect(plain.surface / doubled.surface).toBeCloseTo(4);
  });

  it('lo que sale del ocular más ancho que la pupila no se aprovecha', () => {
    const wide: Rig = { ...model('130/650'), eyepiece: 40 };
    expect(opticsOf(wide).pupil).toBeGreaterThan(7);
    expect(adviceOf(wide).join()).toContain('Se pierde luz');
  });

  it('solo el acromático corto tiene bordes de color', () => {
    expect(opticsOf(model('120/600')).fringe).toBeGreaterThan(0.5);
    expect(opticsOf(model('70/700')).fringe).toBeLessThan(0.4);
    expect(opticsOf(model('100/700')).fringe).toBe(0);
    expect(opticsOf(DOBSON).fringe).toBe(0);
  });

  it('avisa de los aumentos de anuncio', () => {
    const toy: Rig = { ...model('70/700'), eyepiece: 4, barlow: 3 };
    expect(opticsOf(toy).power).toBe(525);
    expect(adviceOf(toy).join()).toContain('Demasiado aumento');
  });

  it('los modelos corrientes, con su ocular, no dan que hablar de aumentos', () => {
    for (const { name, rig } of MODELS) {
      expect(opticsOf(rig).power, name).toBeLessThan(opticsOf(rig).useful);
      expect(TUBES[rig.tube].about, name).toMatch(/\.$/);
    }
  });
});
