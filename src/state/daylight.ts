import { useMemo } from 'react';
import { create } from 'zustand';
import { rulesOf, type SimulationRules } from '@/entities/simulation';
import type { WorldDocument } from '@/entities/types';
import { setRules } from './editorActions';
import { useWorldStore } from './worldStore';

export interface Moment {
  readonly hour: number;
  readonly date: string;
}

/**
 * La hora que es cuando el día pasa solo. Va aparte del laboratorio: si no, cada minuto sería un
 * cambio que deshacer y que guardar. `from`: la que tenía puesta; si la cambian, manda la nueva.
 */
interface Daylight {
  readonly live: (Moment & { readonly lab: string; readonly from: Moment }) | null;
}
export const useDaylight = create<Daylight>()(() => ({ live: null }));

/** h que pasan de una vez: medio grado de sol. */
const STEP = 0.03;
/** s de verdad entre dos movimientos del sol, como poco: cada uno rehace todas las sombras. */
const REST = 0.15;
/** s de verdad contados que todavía no se han pasado. */
let pending = 0;

/** El laboratorio con la hora que es ahora. */
export function withMoment(world: WorldDocument, { live }: Daylight = useDaylight.getState()) {
  const { hour, date } = rulesOf(world.simulation);
  if (live?.lab !== world.id || live.from.hour !== hour || live.from.date !== date) return world;
  const now = { hour: live.hour, date: live.date };
  return { ...world, simulation: { ...world.simulation, ...now } };
}

/** Las reglas del laboratorio abierto, con la hora que es ahora. */
export const rulesNow = (): SimulationRules =>
  rulesOf(withMoment(useWorldStore.getState().world).simulation);

export function useRulesNow(): SimulationRules {
  const id = useWorldStore((state) => state.world.id);
  const simulation = useWorldStore((state) => state.world.simulation);
  const live = useDaylight((state) => state.live);
  return useMemo(
    () =>
      rulesOf(
        withMoment({ ...useWorldStore.getState().world, id, simulation }, { live }).simulation,
      ),
    [id, simulation, live],
  );
}

const nextDay = (date: string, days: number) =>
  new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

/** Pasan `seconds` de los de verdad. */
export function passDay(seconds: number): void {
  const { world } = useWorldStore.getState();
  const base = rulesOf(world.simulation);
  if (base.pace === 0) return;
  pending += seconds;
  const hours = (pending * base.pace) / 3600;
  if (hours < STEP || pending < REST) return;
  pending = 0;
  const now = rulesNow();
  const total = now.hour + hours;
  const days = Math.floor(total / 24);
  useDaylight.setState({
    live: {
      lab: world.id,
      from: { hour: base.hour, date: base.date },
      hour: total - days * 24,
      date: days > 0 ? nextDay(now.date, days) : now.date,
    },
  });
}

/** Cambia algo del día o del clima. Si trae hora, manda; si no, sigue la que es ahora. */
export function setDay(rules: Partial<SimulationRules>) {
  const { hour, date } = rulesNow();
  pending = 0;
  setRules({ hour, date, ...rules });
  useDaylight.setState({ live: null });
}
