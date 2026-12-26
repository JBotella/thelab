import type { Control } from '@/entities/types';

/** Lo que se le hace a un interruptor que está encendido, o apagado. */
export const switchVerb = ({ verbs }: Control, isOn: boolean): string =>
  isOn ? (verbs?.[1] ?? 'Apagar') : (verbs?.[0] ?? 'Encender');
