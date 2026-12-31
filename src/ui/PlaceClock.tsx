import { useRulesNow } from '@/state/daylight';
import { calendar, clock } from './clock';

/** La fecha y la hora de donde está el laboratorio. Sin sitio no hay fecha: solo la hora. */
export function PlaceClock() {
  const { hour, date, place } = useRulesNow();
  return (
    <p className="place-clock">
      <strong>{clock(hour)}</strong>
      {place && (
        <span>
          {place.name}
          <br />
          {calendar(date)}
        </span>
      )}
    </p>
  );
}
