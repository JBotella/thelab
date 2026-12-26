import { describeCelsius, formatCelsius } from '@/engine/rendering/meterScreen';
import type { MeterReading } from '@/systems/thermal/Thermometer';
import { useSimulationStore } from '@/state/simulationStore';
import { TemperatureChart } from './TemperatureChart';

/** De dónde sale lo que marca. */
export function describeTarget({ target, circle }: MeterReading): string {
  if (circle === null) return target;
  const wide = (circle * 100).toLocaleString('es', { maximumSignificantDigits: 2 });
  return `${target}, media de un círculo de ${wide} cm`;
}

/** A pie, lo que marca el termómetro que se lleva y cómo ha ido cambiando. */
export function HandMeter() {
  const reading = useSimulationStore((state) => state.handMeter);
  if (!reading) return null;
  const { max, log } = reading;
  return (
    <section className="panel hand-meter" aria-label="Termómetro">
      <p className="hand-meter__value">{describeCelsius(reading)}</p>
      <p>{describeTarget(reading)}</p>
      {max !== null && <p>Máxima: {formatCelsius(max)}</p>}
      <TemperatureChart log={log} pointable={false} />
    </section>
  );
}
