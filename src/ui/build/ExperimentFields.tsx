import { useState } from 'react';
import { describeCelsius, formatCelsius } from '@/engine/rendering/meterScreen';
import { formatQuantity } from '@/engine/rendering/panelScreen';
import { describeTarget } from '@/ui/HandMeter';
import { TemperatureChart } from '@/ui/TemperatureChart';
import { volumeOf } from '@/core/geometry';
import { profileHeight } from '@/core/shell';
import { getPart } from '@/entities/registry';
import { getMaterial, type MaterialId } from '@/materials/catalog';
import { SUBSTANCES } from '@/entities/substances';
import type { EntityRecord } from '@/entities/types';
import { addSolid } from '@/state/editorActions';
import { formatGrams } from '@/state/dose';
import { useSimulationStore } from '@/state/simulationStore';
import { Icon } from './icons';
import { NumberField } from './NumberField';

const decimal = (value: number, digits: number) =>
  value.toLocaleString('es', { maximumFractionDigits: digits });

function Rows({ rows }: { rows: readonly (readonly [string, string])[] }) {
  return rows.map(([label, text]) => (
    <p key={label} className="inspector__value">
      <span>{label}</span>
      <strong>{text}</strong>
    </p>
  ));
}

const SOLIDS = SUBSTANCES.flatMap(({ name, solid }, index) => (solid ? [{ name, index }] : []));
const SODIUM = SUBSTANCES.findIndex(({ name }) => name === 'Sodio');

/** Echar un sólido en el recipiente seleccionado, con los gramos que se quiera. */
export function SolidFields({ entity }: { entity: EntityRecord }) {
  const [substance, setSubstance] = useState(SODIUM);
  const [grams, setGrams] = useState(5);
  const isDry = useSimulationStore(({ mixture }) => !mixture || mixture.volume <= 0);
  return (
    <fieldset>
      <legend>Echar un sólido</legend>
      <label className="field field--wide">
        <span>Sólido</span>
        <select value={substance} onChange={(event) => setSubstance(Number(event.target.value))}>
          {SOLIDS.map(({ name, index }) => (
            <option key={index} value={index}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <NumberField
        label="Cantidad"
        unit="g"
        min={0.01}
        max={10_000}
        value={grams}
        onCommit={(value) => setGrams(Math.min(10_000, Math.max(0.01, value)))}
      />
      <button
        type="button"
        className="tool inspector__power"
        disabled={isDry}
        title={isDry ? 'Está vacío: hace falta un líquido' : 'Lo echa de una vez'}
        onClick={() => addSolid(entity.id, substance, grams)}
      >
        <Icon name="chemistry.beaker" />
        Echar {formatGrams(grams)}
      </button>
    </fieldset>
  );
}

/** Lo hinchado que está el globo seleccionado, y lo que levanta. */
export function BalloonFields() {
  const balloon = useSimulationStore((state) => state.balloon);
  if (!balloon) return null;
  const { radius, moles, fill, lifts } = balloon;
  const grams = lifts * 1000;
  return (
    <Rows
      rows={[
        ['Diámetro', `${decimal(radius * 200, 1)} cm`],
        ['Gas', `${decimal(moles, 3)} mol (${decimal(fill * 100, 0)} %)`],
        grams > 0 ? ['Levanta', formatGrams(grams)] : ['Pesa', formatGrams(-grams)],
      ]}
    />
  );
}

/** Lo que hay que fundir para llenar un molde. */
export function MouldFields({ entity }: { entity: EntityRecord }) {
  const model = getPart(entity.type).chemical?.(entity.params);
  if (model?.kind !== 'mould') return null;
  const volume = volumeOf(model.shape(profileHeight(model.interior.profile)));
  const of = (id: MaterialId) => formatGrams(volume * getMaterial(id).physical.density * 1000);
  return (
    <Rows
      rows={[
        ['Metal para llenarlo', `${decimal(volume * 1e6, 1)} cm³`],
        ['Si es aluminio', of('aluminium')],
        ['Si es cobre', of('copper')],
      ]}
    />
  );
}

/** Lo que marca el termómetro seleccionado, y la gráfica del experimento. */
export function MeterFields({ entity }: { entity: EntityRecord }) {
  const reading = useSimulationStore((state) => state.meter);
  if (!reading) return null;
  const { max, min, log } = reading;
  return (
    <>
      <Rows
        rows={[
          ['Marca', describeCelsius(reading)],
          ...(reading.target ? [['Mide', describeTarget(reading)] as const] : []),
          ...(max === null || min === null
            ? []
            : [['Mín. y máx.', `${formatCelsius(min)} · ${formatCelsius(max)}`] as const]),
        ]}
      />
      <TemperatureChart log={log} />
      <button
        type="button"
        className="tool inspector__power"
        title="Borra lo medido hasta ahora. También empieza sola al iniciar la simulación."
        onClick={() => useSimulationStore.setState({ clearing: entity.id })}
      >
        <Icon name={entity.type} />
        Empezar otra gráfica
      </button>
    </>
  );
}

/** Lo que mide el aparato seleccionado. */
export function GaugeFields({ isElectric }: { isElectric: boolean }) {
  const gauge = useSimulationStore((state) => state.gauge);
  if (!gauge) return null;
  return (
    <>
      <Rows
        rows={gauge.quantities
          // La tensión y la corriente ya salen con las del circuito.
          .filter(({ unit }) => !isElectric || (unit !== 'V' && unit !== 'A'))
          .map((quantity) => [quantity.label, formatQuantity(quantity)] as const)}
      />
      {gauge.status && <p className="inspector__hint">{gauge.status}.</p>}
    </>
  );
}

/** A cuánto está la cámara del horno seleccionado. */
export function FurnaceFields() {
  const furnace = useSimulationStore((state) => state.furnace);
  if (!furnace) return null;
  const { celsius, target } = furnace;
  return <Rows rows={[['Dentro', `${decimal(celsius, 0)} °C de ${decimal(target, 0)}`]]} />;
}

/** Adónde llega el láser seleccionado, y lo que calienta allí. */
export function LaserFields() {
  const laser = useSimulationStore((state) => state.laser);
  if (!laser) return null;
  const { length, spot, power, target, celsius } = laser;
  const density = power / (Math.PI * (spot * 100) ** 2);
  return (
    <Rows
      rows={[
        ['Recorre', `${decimal(length, 2)} m`],
        ['Mancha', `${decimal(spot * 2000, 1)} mm de ancho`],
        ['Concentra', `${density.toLocaleString('es', { maximumSignificantDigits: 3 })} W/cm²`],
        ...(target && celsius !== null
          ? [[target, `hasta ${decimal(Math.min(celsius, 3000), 0)} °C`] as const]
          : []),
      ]}
    />
  );
}
