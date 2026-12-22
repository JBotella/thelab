import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { useSessionStore } from './sessionStore';

/** Parte del depósito por debajo de la que, a pie, E llena en vez de encender. */
const LOW = 0.05;

/** Un motor casi vacío, o un bidón empezado. */
export const wantsFuel = (
  { type }: EntityRecord,
  { litres, capacity }: { litres: number; capacity: number },
): boolean => litres < capacity * (getPart(type).engine ? LOW : 0.98);

/** Llena un depósito y cuenta lo que ha pasado. */
export function refuel(
  lab: { refuel(id: string): number },
  { id, type, name }: EntityRecord,
): void {
  const added = lab.refuel(id);
  const litres = added.toLocaleString('es', { maximumFractionDigits: 2 });
  const notice =
    added > 0
      ? `${name}: ${litres} L de gasolina.`
      : getPart(type).engine
        ? `${name}: no hay ningún bidón con gasolina a menos de 3 m, o ya está lleno.`
        : `${name}: ya está lleno.`;
  useSessionStore.setState({ notice });
}
