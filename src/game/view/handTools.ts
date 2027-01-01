import { AMMO } from '@/entities/ballistics/data';
import { getPart } from '@/entities/registry';
import type { EntityRecord, PartParams } from '@/entities/types';
import { useSessionStore } from '@/state/sessionStore';

const EMPTY = {
  meter: null,
  torch: null,
  extinguisher: null,
  gun: null,
  gunFrom: null,
  taken: null,
};

const FIRST_AMMO = Math.max(
  0,
  AMMO.findIndex(({ name }) => name === '9 mm Parabellum'),
);
const usual = (type: string): PartParams =>
  Object.fromEntries(getPart(type).params.map(({ key, default: value }) => [key, value]));

// En la mano solo cabe una herramienta: al coger una, la otra vuelve a su sitio. Lo que se coge deja
// de estar donde estaba: `taken` es la pieza, o su soporte en la mesa.

export const takeMeter = (type: string, taken: string | null = null) =>
  useSessionStore.setState({ ...EMPTY, meter: type, taken });

/** El de la mesa, si no se dice otro. */
export const takeTorch = (own?: Pick<EntityRecord, 'id' | 'params'>) =>
  useSessionStore.setState({
    ...EMPTY,
    torch: own?.params ?? usual('chemistry.torch'),
    taken: own?.id ?? 'torch',
  });

export const takeExtinguisher = (params: Partial<PartParams>, taken: string) =>
  useSessionStore.setState({
    ...EMPTY,
    extinguisher: { ...usual('chemistry.extinguisher'), ...params } as PartParams,
    taken,
  });

/** El de la pared del sótano, o uno como el que se mira: ese se queda en su sitio. */
export const takeGun = (own?: Pick<EntityRecord, 'id' | 'params'>) =>
  useSessionStore.setState({
    ...EMPTY,
    gun: own?.params ?? { ...usual('ballistics.gun'), ammo: FIRST_AMMO },
    gunFrom: own?.id ?? null,
    taken: own ? null : 'gun',
  });

export const dropTool = () => useSessionStore.setState(EMPTY);

export const hasTool = () => {
  const { meter, torch, extinguisher } = useSessionStore.getState();
  return meter !== null || torch !== null || extinguisher !== null;
};
