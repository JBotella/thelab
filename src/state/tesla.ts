import { create } from 'zustand';
import { ROD } from '@/game/level/tesla';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { TESLA_POWER } from '@/game/runtime/TeslaCoil';
import { useSessionStore } from './sessionStore';

interface TeslaState {
  readonly isNear: boolean;
  /** Lo que se lee en el panel. */
  readonly isOn: boolean;
  readonly hasMusic: boolean;
  readonly power: number;
  readonly reach: number;
  readonly volts: number;
  readonly gap: number;
  /** V/m donde está quien mira, y si está en la jaula. */
  readonly field: number;
  readonly isSafe: boolean;
  /** Dónde ha dado la última chispa. */
  readonly last: string | null;
}

export const useTesla = create<TeslaState>()(() => ({
  isNear: false,
  isOn: false,
  hasMusic: false,
  power: 6,
  reach: 0,
  volts: 0,
  gap: ROD.gaps[1]!,
  field: 0,
  isSafe: false,
  last: null,
}));

const say = (notice: string) => useSessionStore.setState({ notice });

export const toggleCoil = ({ tesla }: GameRuntime) => tesla.toggle();

export function changeCoilPower({ tesla }: GameRuntime, way: 1 | -1): void {
  const { least, most, step } = TESLA_POWER;
  tesla.power = Math.min(most, Math.max(least, tesla.power + way * step));
  say(
    `${tesla.power} kW: chispas de hasta ${tesla.reach.toLocaleString('es', { maximumFractionDigits: 1 })} m.`,
  );
}

export function moveRod({ tesla }: GameRuntime): void {
  tesla.rod = (tesla.rod + 1) % ROD.gaps.length;
  say(`La varilla, a ${ROD.gaps[tesla.rod]!.toLocaleString('es')} m.`);
}

export function toggleMusic({ tesla }: GameRuntime): void {
  tesla.hasMusic = !tesla.hasMusic;
  if (tesla.hasMusic && !tesla.isOn) tesla.toggle();
  say(tesla.hasMusic ? 'Las chispas tocan el «Himno de la alegría».' : 'Sin música.');
}

export const tellShock = () => say('¡Te ha dado! Métete en la jaula: por dentro no pasa nada.');
