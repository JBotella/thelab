import { expect, it } from 'vitest';
import { captureName } from './captures';

it('el nombre de una captura sirve como archivo y lleva la fecha', () => {
  const when = new Date(2026, 11, 9, 8, 5, 3);
  expect(captureName('Mi máquina nº 1', when)).toBe('mi-maquina-n-1-2026-12-09-08-05-03');
  expect(captureName('¿?', when)).toBe('captura-2026-12-09-08-05-03');
  // El servidor no admite más de 64 caracteres.
  expect(captureName('ñ'.repeat(200), when).length).toBeLessThanOrEqual(64);
});
