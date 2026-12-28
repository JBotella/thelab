import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { SprintReading } from '@/systems/vehicles/Sprint';
import { improve, marksOf, NO_BEST, sameBest, type Best } from '@/systems/vehicles/records';

/** Salir parado o lanzado no se compara: son dos marcas distintas. */
export interface CarRecords {
  readonly standing?: Best;
  readonly rolling?: Best;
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

export function forgetRecords(car: string): void {
  setState(({ cars }) => ({
    cars: Object.fromEntries(Object.entries(cars).filter(([key]) => key !== car)),
  }));
}
