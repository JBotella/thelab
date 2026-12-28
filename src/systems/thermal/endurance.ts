import { getPart } from '@/entities/registry';
import type { ElectricalModel, EntityRecord } from '@/entities/types';

/** °C a los que se estropea un aparato: se le quema el barniz del hilo, o se le va el chip. */
const DEVICES: Partial<Record<ElectricalModel['kind'], number>> = {
  battery: 130,
  controller: 125,
  sensor: 125,
  motor: 180,
  // En marcha se calientan solos hasta cerca de su límite.
  diode: 300,
  switch: 200,
  fuse: 200,
};
const DEVICE = 150;
/** Un motor de gasolina: se queda sin aceite y se gripa. En marcha se refrigera solo. */
const ENGINE = 250;

/** °C que aguanta una máquina sin estropearse; null si no es una, o si está hecha para eso. */
export function enduranceOf({ type, params }: Pick<EntityRecord, 'type' | 'params'>) {
  const part = getPart(type);
  if (part.engine) return ENGINE;
  if (part.servo || part.trolley) return DEVICE;
  const kind = part.electrical?.(params).model.kind;
  // Una resistencia, una bombilla o un horno viven de calentarse.
  if (part.meter || kind === undefined || kind === 'resistor') return null;
  return DEVICES[kind] ?? DEVICE;
}
