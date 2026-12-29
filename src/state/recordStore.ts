import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { JumpReading } from '@/systems/vehicles/Jump';
import type { RingsReading } from '@/systems/vehicles/Rings';
import type { Mark, SledReading } from '@/systems/vehicles/Sled';
import type { SprintReading } from '@/systems/vehicles/Sprint';
import { improve, marksOf, NO_BEST, sameBest, type Best } from '@/systems/vehicles/records';

/** El salto más largo, con todo lo suyo. */
export type BestJump = Pick<JumpReading, 'distance' | 'height' | 'time' | 'speed'>;

/** Salir parado o lanzado no se compara: son dos marcas distintas. */
export interface CarRecords {
  readonly standing?: Best;
  readonly rolling?: Best;
  readonly jump?: BestJump;
  /** s de su mejor vuelta al circuito de aros. */
  readonly rings?: number;
  /** En la vía: m/s como mucho, g al acelerar, y s en cada distancia y en cada velocidad. */
  readonly sled?: SledBest;
}

interface RecordState {
  /** Por laboratorio y coche. */
  cars: Readonly<Record<string, CarRecords>>;
  /** El que está en la recta. */
  current: string | null;
  /** Sus marcas al empezar esta tanda, para comparar; null si no corre. */
  before: Best | null;
}

/** Marcas del jugador en este equipo: no van en el laboratorio, ni se deshacen. */
export const useRecordStore = create<RecordState>()(
  persist((): RecordState => ({ cars: {}, current: null, before: null }), {
    name: 'the-lab/records',
    version: 1,
    partialize: ({ cars }) => ({ cars }),
  }),
);
const { getState, setState } = useRecordStore;

export const recordKey = (labId: string, carId: string) => `${labId}/${carId}`;

/** Sigue una tanda y se queda con lo que mejore. Se llama mientras se conduce. */
export function followSprint(car: string, sprint: SprintReading | null): void {
  const { cars, current, before } = getState();
  if (!sprint || sprint.state === 'ready') {
    if (current !== car || before !== null) setState({ current: car, before: null });
    return;
  }
  const kind = sprint.standing ? 'standing' : 'rolling';
  const best = cars[car]?.[kind] ?? NO_BEST;
  if (current !== car || before === null) setState({ current: car, before: best });
  const next = improve(best, marksOf(sprint));
  if (sameBest(best, next)) return;
  setState({ cars: { ...cars, [car]: { ...cars[car], [kind]: next } } });
}

/** Se queda con un salto si es el más largo. Volcando no vale, y con alas es volar. */
export function followJump(car: string, jump: JumpReading | null, winged: boolean): void {
  if (!jump?.clean || winged) return;
  const { cars } = getState();
  const { distance, height, time, speed } = jump;
  if (distance <= (cars[car]?.jump?.distance ?? 0)) return;
  const best = { distance, height, time, speed };
  setState({ cars: { ...cars, [car]: { ...cars[car], jump: best } } });
}

/** Se queda con una vuelta a los aros si es la más rápida. */
export function followRings(craft: string, { state, time }: RingsReading): void {
  const { cars } = getState();
  if (state !== 'done' || time >= (cars[craft]?.rings ?? Infinity)) return;
  setState({ cars: { ...cars, [craft]: { ...cars[craft], rings: time } } });
}

/** Lo mejor de cada prueba, por separado. */
export interface SledBest {
  readonly top: number;
  readonly push: number;
  readonly splits: Readonly<Record<number, number>>;
  readonly paces: Readonly<Record<number, number>>;
}

const quickest = (best: Readonly<Record<number, number>> = {}, marks: readonly Mark[]) => ({
  ...best,
  ...Object.fromEntries(marks.map(({ at, time }) => [at, Math.min(time, best[at] ?? Infinity)])),
});

/** Se queda con lo que mejore una prueba de vagoneta, al acabarla. */
export function followSled(id: string, { state, top, push, splits, paces }: SledReading): void {
  if (state !== 'done') return;
  const { cars } = getState();
  const best = cars[id]?.sled;
  const next: SledBest = {
    top: Math.max(top, best?.top ?? 0),
    push: Math.max(push, best?.push ?? 0),
    splits: quickest(best?.splits, splits),
    paces: quickest(best?.paces, paces),
  };
  if (JSON.stringify(next) === JSON.stringify(best)) return;
  setState({ cars: { ...cars, [id]: { ...cars[id], sled: next } } });
}

export function forgetRecords(car: string): void {
  setState(({ cars }) => ({
    cars: Object.fromEntries(Object.entries(cars).filter(([key]) => key !== car)),
  }));
}
