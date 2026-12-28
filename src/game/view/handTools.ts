import { getPart } from '@/entities/registry';
import type { PartParams } from '@/entities/types';
import { useSessionStore } from '@/state/sessionStore';

const EMPTY = { meter: null, torch: null, extinguisher: null };

const usual = (type: string): PartParams =>
  Object.fromEntries(getPart(type).params.map(({ key, default: value }) => [key, value]));

// En la mano solo cabe una herramienta: al coger una se deja la otra.

export const takeMeter = (type: string) => useSessionStore.setState({ ...EMPTY, meter: type });

/** Uno como los nuevos, o con los ajustes de otro. */
export const takeTorch = (params = usual('chemistry.torch')) =>
  useSessionStore.setState({ ...EMPTY, torch: params });

export const takeExtinguisher = (params: Partial<PartParams>) =>
  useSessionStore.setState({
    ...EMPTY,
    extinguisher: { ...usual('chemistry.extinguisher'), ...params } as PartParams,
  });

export const dropTool = () => useSessionStore.setState(EMPTY);

export const hasTool = () => {
  const { meter, torch, extinguisher } = useSessionStore.getState();
  return meter !== null || torch !== null || extinguisher !== null;
};
