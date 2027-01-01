import { create } from 'zustand';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { SHIELDS, SOURCES } from '@/systems/quantum/radiation';
import { useSessionStore } from './sessionStore';

interface CloudState {
  readonly isNear: boolean;
  readonly source: number;
  readonly shield: number;
  readonly hasMagnet: boolean;
  readonly elapsed: number;
  readonly measured: readonly (number | null)[];
}

export const useCloud = create<CloudState>()(() => ({
  isNear: false,
  source: 0,
  shield: 0,
  hasMagnet: false,
  elapsed: 0,
  measured: SHIELDS.map(() => null),
}));

const say = (notice: string) => useSessionStore.setState({ notice });

export function nextSource({ cloud }: GameRuntime): void {
  const source = (cloud.source + 1) % SOURCES.length;
  cloud.choose({ source, shield: 0 });
  say(`${SOURCES[source]!.name}.`);
}
export function nextShield({ cloud }: GameRuntime): void {
  const shield = (cloud.shield + 1) % SHIELDS.length;
  cloud.choose({ shield });
  say(`Delante de la fuente: ${SHIELDS[shield]!.name.toLowerCase()}.`);
}
export function toggleMagnet({ cloud }: GameRuntime): void {
  cloud.choose({ hasMagnet: !cloud.hasMagnet });
  say(cloud.hasMagnet ? 'Con imán: lo que lleva carga se tuerce.' : 'Sin imán.');
}
