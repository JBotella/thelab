import { create } from 'zustand';
import { ROD } from '@/game/level/tesla';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { TESLA_POWER } from '@/game/runtime/TeslaCoil';
import { action, choice, nextIn, range, unit, type RigSetting } from '@/game/runtime/rigs/Rig';
import { useSessionStore } from './sessionStore';

interface TeslaState {
  readonly isNear: boolean;
  /** Lo que se lee en el panel. */
  readonly isOn: boolean;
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
  tesla.gap = nextIn(ROD.gaps, tesla.gap);
  say(`La varilla, a ${tesla.gap.toLocaleString('es')} m.`);
}

export const tellShock = () => say('¡Te ha dado! Métete en la jaula: por dentro no pasa nada.');

const MAINS = [
  { name: '50 Hz, como en Europa', hertz: 50 },
  { name: '60 Hz, como en América', hertz: 60 },
] as const;

export function coilSettings({ tesla }: GameRuntime): readonly RigSetting[] {
  return [
    action(tesla.isOn ? 'Apagar' : 'Encender', 'power'),
    range(
      'Potencia',
      tesla.power,
      [0.1, TESLA_POWER.most, 0.1],
      unit('kW', 1),
      (power) => (tesla.power = power),
      'La chispa crece con la raíz de la potencia.',
    ),
    range(
      'Varilla de tierra',
      tesla.gap,
      [ROD.least, ROD.most, 0.05],
      unit('m', 2),
      (gap) => (tesla.gap = gap),
      'Desde el anillo. Si queda más cerca que la chispa, salta a ella.',
    ),
    choice(
      'Red eléctrica',
      MAINS,
      MAINS.find(({ hertz }) => hertz === tesla.mains)!.name,
      ({ hertz }) => (tesla.mains = hertz),
      'Salta dos veces por vuelta: es el zumbido que se oye.',
    ),
  ];
}
