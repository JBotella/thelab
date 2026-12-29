import type { ActionId } from '@/core/keys';
import { useKeyNames } from '@/state/keys';
import { useSessionStore, type DroneDash } from '@/state/sessionStore';
import { decimal, Rows, type Row } from './Dashboard';

/** Parte de la carga por debajo de la que se avisa. */
const LOW_BATTERY = 0.2;

/** Por qué no vuela, o qué le pasa. */
function findTrouble(drone: DroneDash): string | null {
  const { rotors, working, supply, charge, strength, manual, flying } = drone;
  if (rotors === 0) return 'No lleva rotores eléctricos: suéldalos a su armazón.';
  if (charge === null)
    return 'La controladora no recibe corriente: únela con dos cables a una batería.';
  if (charge === 0) return 'La batería se ha agotado.';
  if (supply < 0.05) return 'A la controladora no le llega corriente: puede haberse quemado.';
  if (working === 0) return 'Aquí no hay aire que empujar.';
  if (strength < 1) return 'Sus rotores no pueden con su peso.';
  if (working < rotors)
    return `Fallan ${rotors - working} de sus ${rotors} rotores.`.replace(
      'Fallan 1 de',
      'Falla 1 de',
    );
  if (charge < LOW_BATTERY) return 'Queda poca batería: pósalo.';
  if (manual && flying) return 'Vuelo manual: no frena ni guarda la altura.';
  return null;
}

/** Lo que cuenta el dron que se pilota, y con qué teclas. */
export function DronePanel() {
  const drone = useSessionStore((state) => state.drone);
  const onboard = useSessionStore((state) => state.onboard);
  if (!drone) return null;
  const { speed, altitude, climb, watts, charge, left, hook, manual } = drone;
  const trouble = findTrouble(drone);
  const minutes = left / 60;
  const rows: Row[] = [
    ['Altura', `${decimal(altitude, 1)} m`],
    [climb < -0.05 ? 'Baja' : 'Sube', `${decimal(Math.abs(climb), 1)} m/s`],
    ['Ahora gasta', `${decimal(watts, 0)} W`],
    ['Batería', charge === null ? 'sin unir' : `${decimal(charge * 100, 0)} %`],
    ['Le queda', minutes < 600 ? `${decimal(minutes, 0)} min` : '—'],
  ];
  return (
    <section className="dash" aria-label="Mando del dron">
      <p className="dash__speed">
        <strong>{decimal(speed * 3.6, 0)}</strong> km/h
      </p>
      <Rows rows={rows} />
      <meter min={0} max={1} low={LOW_BATTERY} value={charge ?? 0} aria-label="Batería" />
      {trouble && <p className="dash__alert">{trouble}</p>}
      <p className="dash__keys">
        <Key actions={['forward', 'left', 'back', 'right']} text="mover" />
        <Key actions={['rise', 'sink']} text="subir y bajar" />
        <Key actions={['turnLeft', 'turnRight']} text="girar" />
        {hook !== null && (
          <Key actions={['hook']} text={`${hook ? 'abrir' : 'cerrar'} el gancho`} />
        )}
        <Key actions={['view']} text={onboard ? 'ver desde fuera' : 'ver desde él'} />
        <Key actions={['assist']} text={manual ? 'con ayuda' : 'manual'} />
        <Key actions={['release']} text="soltar el mando" />
      </p>
    </section>
  );
}

/** Unas teclas y lo que hacen, sin partirse entre dos líneas. */
function Key({ actions, text }: { actions: readonly ActionId[]; text: string }) {
  const keyOf = useKeyNames();
  return (
    <>
      <span className="dash__key">
        {actions.map((action) => (
          <kbd key={action}>{keyOf(action)}</kbd>
        ))}{' '}
        {text}
      </span>{' '}
    </>
  );
}
