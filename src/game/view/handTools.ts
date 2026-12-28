import type { PartParams } from '@/entities/types';
import { getPart } from '@/entities/registry';
import { useSessionStore } from '@/state/sessionStore';

// En la mano solo cabe una herramienta: al coger una se deja la otra.

export const takeMeter = (type: string) => useSessionStore.setState({ meter: type, torch: null });

/** Uno como los nuevos, o con los ajustes de otro. */
export function takeTorch(params?: PartParams): void {
  const usual = getPart('chemistry.torch').params.map(({ key, default: value }) => [key, value]);
  const torch: PartParams = params ?? Object.fromEntries(usual);
  useSessionStore.setState({ torch, meter: null });
}
