import { expect, it } from 'vitest';
import { SALTS } from '@/entities/separation/data';
import { boilMixture, soluble } from './separation';

const ATM = 101_325;

it('el alcohol y el agua hierven a lo que dicen las tablas', () => {
  expect(boilMixture(0, ATM).celsius).toBeCloseTo(100, 0);
  expect(boilMixture(1, ATM).celsius).toBeCloseTo(78.3, 0);
  // Al 10 % de moles: unos 87 °C, y el vapor sale con un 44 %.
  const wine = boilMixture(0.1, ATM);
  expect(wine.celsius).toBeGreaterThan(85);
  expect(wine.celsius).toBeLessThan(88);
  expect(wine.vapour).toBeGreaterThan(0.4);
  expect(wine.vapour).toBeLessThan(0.47);
});

it('no se pasa del 96 % de alcohol: ahí el vapor es igual que el líquido', () => {
  expect(boilMixture(0.6, ATM).vapour).toBeGreaterThan(0.6);
  expect(Math.abs(boilMixture(0.88, ATM).vapour - 0.88)).toBeLessThan(0.02);
  expect(boilMixture(0.96, ATM).vapour).toBeLessThan(0.96);
});

it('en caliente se disuelve más, salvo la sal, que casi igual', () => {
  const [copper, alum, salt] = SALTS;
  expect(soluble(copper!, 50)).toBeCloseTo(53.2, 1);
  expect(soluble(alum!, 60) / soluble(alum!, 20)).toBeGreaterThan(4);
  expect(soluble(salt!, 60) / soluble(salt!, 20)).toBeLessThan(1.05);
});
