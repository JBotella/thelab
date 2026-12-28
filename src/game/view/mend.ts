import type { EntityId } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useSessionStore } from '@/state/sessionStore';

/** Repara una pieza, si ya no quema. */
export function mend(runtime: GameRuntime, id: EntityId): void {
  const celsius = runtime.repair(id);
  if (celsius === null) return;
  const notice = runtime.burnOf(id)?.burning
    ? 'Está ardiendo: apágalo antes de repararlo. En la mesa de química hay extintores.'
    : `Aún está a ${Math.round(celsius)} °C: se podrá reparar cuando se enfríe.`;
  useSessionStore.setState({ notice });
}
