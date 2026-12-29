import { expect, it } from 'vitest';
import { ATMOSPHERE, boilingPoint, saturation } from './pressure';

it('el agua hierve a los grados que dicen las tablas', () => {
  expect(boilingPoint(ATMOSPHERE)).toBeCloseTo(100, 0);
  // En la cima del Everest, y a 2,3 kPa, con la mano.
  expect(boilingPoint(33_700)).toBeGreaterThan(70);
  expect(boilingPoint(33_700)).toBeLessThan(73);
  expect(boilingPoint(2_339)).toBeCloseTo(20, 0);
  // En una olla exprés.
  expect(boilingPoint(200_000)).toBeCloseTo(120, 0);
  expect(boilingPoint(10)).toBeLessThan(0.5);
});

it('la presión del vapor y el punto de ebullición son lo mismo al revés', () => {
  for (const celsius of [5, 20, 60, 99, 120, 160]) {
    expect(Math.abs(boilingPoint(saturation(celsius)) - celsius)).toBeLessThan(0.5);
  }
});
