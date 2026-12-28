import { describe, expect, it } from 'vitest';
import { Sprint } from './Sprint';

const COURSE = { start: 100, split: 400, length: 1000, halfWidth: 7 };
const DT = 1 / 60;

/** Conduce con aceleración constante desde `z`, hasta `until`. */
function drive(sprint: Sprint, z: number, speed: number, acceleration: number, until: number) {
  for (let i = 0; z < until && i < 1e5; i++) {
    sprint.step(DT, z, 0, speed);
    z += speed * DT + (acceleration * DT * DT) / 2;
    speed += acceleration * DT;
  }
  sprint.step(DT, z, 0, speed);
}

describe('cronómetro de la recta', () => {
  it('desde parado en la línea da lo que dice la fórmula', () => {
    const sprint = new Sprint(COURSE);
    drive(sprint, 99.999, 0, 5, 1200);
    const { state, standing, time, split, finish, hundred, top } = sprint.reading!;
    expect(state).toBe('done');
    expect(standing).toBe(true);
    // t = √(2d/a), v = √(2ad).
    expect(split!.time).toBeCloseTo(Math.sqrt(800 / 5), 1);
    expect(finish!.time).toBeCloseTo(20, 1);
    expect(time).toBe(finish!.time);
    expect(finish!.speed).toBeCloseTo(100, 0);
    expect(hundred).toBeCloseTo(100 / 3.6 / 5, 1);
    // La punta es la del tramo: después de la meta ya no cuenta.
    expect(top).toBeCloseTo(100, 0);
  });

  it('no depende de en qué punto del paso se cruza la línea', () => {
    const times = [0, 0.13, 0.29, 0.41].map((offset) => {
      const sprint = new Sprint(COURSE);
      drive(sprint, 50 + offset, 30, 0, 1200);
      return sprint.reading!;
    });
    for (const { finish, standing, hundred } of times) {
      expect(finish!.time).toBeCloseTo(1000 / 30, 6);
      expect(standing).toBe(false);
      expect(hundred).toBeNull();
    }
  });

  it('pararse lejos de la salida no cuenta como salir parado', () => {
    const sprint = new Sprint(COURSE);
    drive(sprint, 40, 0, 5, 200);
    expect(sprint.reading!.state).toBe('running');
    expect(sprint.reading!.standing).toBe(false);
  });

  it('salirse de la carretera la anula, y volver detrás de la salida empieza otra', () => {
    const sprint = new Sprint(COURSE);
    drive(sprint, 90, 30, 0, 300);
    sprint.step(DT, 300.5, 12, 30);
    expect(sprint.reading!.state).toBe('ready');
    drive(sprint, 301, 30, 0, 320);
    expect(sprint.reading!.state).toBe('ready');
    sprint.reset();
    drive(sprint, 90, 30, 0, 1200);
    expect(sprint.reading!.state).toBe('done');
    // Vuelve conduciendo en sentido contrario.
    for (let z = 1200; z > 95; z -= 0.5) sprint.step(DT, z, 0, 30);
    expect(sprint.reading!.state).toBe('ready');
    drive(sprint, 95, 30, 0, 150);
    expect(sprint.reading!.state).toBe('running');
  });

  it('si alguien lo mueve de sitio no cuenta como cruzar las líneas', () => {
    const sprint = new Sprint(COURSE);
    drive(sprint, 50, 10, 0, 60);
    sprint.step(DT, 900, 0, 10);
    sprint.step(DT, 900.2, 0, 10);
    expect(sprint.reading!.state).toBe('ready');
  });
});
