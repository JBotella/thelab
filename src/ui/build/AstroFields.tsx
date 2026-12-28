import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { describeAstro, formatPeriod, loadSystem, previewOf, setDistance } from '@/state/astronomy';
import { visitSkyOf } from '@/state/planetariumStore';
import { useSimulationStore } from '@/state/simulationStore';
import { useWorldStore } from '@/state/worldStore';
import { DAY } from '@/systems/astronomy/Orbits';
import { SYSTEMS } from '@/systems/astronomy/systems';
import { NumberField } from './NumberField';

const Rows = ({ rows }: { rows: readonly (readonly [string, string])[] }) =>
  rows.map(([label, text]) => (
    <p key={label} className="inspector__value">
      <span>{label}</span>
      <strong>{text}</strong>
    </p>
  ));

/** Órbita del astro seleccionado, o el tiempo que lleva la mesa. */
export function AstroFields({ entity, editable }: { entity: EntityRecord; editable: boolean }) {
  const { celestial, orrery } = getPart(entity.type);
  const world = useWorldStore((state) => state.world);
  const live = useSimulationStore((state) => state.astro);
  const time = useSimulationStore((state) => state.orrery);
  if (orrery) {
    if (editable) {
      return (
        <label className="field field--wide">
          <span>Poner un sistema</span>
          <select
            value=""
            onChange={(event) => loadSystem(Number(event.target.value), entity, false)}
          >
            <option value="" disabled>
              Elegir…
            </option>
            {SYSTEMS.map(({ name }, index) => (
              <option key={name} value={index}>
                {name}
              </option>
            ))}
          </select>
        </label>
      );
    }
    if (!time) return null;
    return (
      <fieldset>
        <legend>Tiempo en la mesa</legend>
        <Rows rows={[['Han pasado', formatPeriod(time.days * DAY)]]} />
        {time.pace < 0.9 && (
          <p className="inspector__hint">
            Va al {Math.round(time.pace * 100)} % de lo pedido: hay un astro que gira tan deprisa
            que no da tiempo a calcularlo mejor.
          </p>
        )}
      </fieldset>
    );
  }
  if (!celestial) return null;
  const reading = live ?? previewOf(world, entity.id)?.readingOf(entity.id);
  if (!reading) {
    return <p className="inspector__hint">Ponlo sobre una mesa de órbitas para que se mueva.</p>;
  }
  const { orbit } = reading;
  return (
    <fieldset>
      <legend>Órbita</legend>
      {editable && orbit && (
        <NumberField
          label="Distancia, en millones de km"
          unit=""
          min={0.001}
          max={20_000}
          value={Number((orbit.distance / 1e9).toPrecision(6))}
          onCommit={(value) => setDistance(entity, value * 1e9)}
        />
      )}
      <Rows rows={describeAstro(reading).filter(([label]) => !editable || label !== 'Distancia')} />
      {live?.state === 'orbit' && (
        <button type="button" className="tool" onClick={() => visitSkyOf(entity.id)}>
          Ver el cielo desde aquí
        </button>
      )}
    </fieldset>
  );
}
