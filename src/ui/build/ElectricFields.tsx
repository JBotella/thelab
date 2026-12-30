import type { KeyboardEvent } from 'react';
import { clamp } from '@/core/math';
import { getPart, repairLabel, supplyOf } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import {
  beginControl,
  endControl,
  isSwitch,
  pressButton,
  releaseButton,
  setControl,
  toggleSwitch,
} from '@/state/editorActions';
import { describeStroke } from '@/systems/engines/strokes';
import { useSimulationStore } from '@/state/simulationStore';
import { useWorldStore } from '@/state/worldStore';
import { controlOf } from '@/systems/electricity/terminals';
import { switchVerb } from '../switchVerb';
import { Icon } from './icons';
import { NumberField } from './NumberField';
import { ScopeFields } from './ScopeFields';

/** Con el ratón o el teclado, solo mientras se mantiene. */
function PushButton({ entity }: { entity: EntityRecord }) {
  const pressed = useSimulationStore((state) => state.pressed === entity.id);
  const isPressKey = (event: KeyboardEvent) => event.key === ' ' || event.key === 'Enter';
  return (
    <button
      type="button"
      className={`tool inspector__power ${pressed ? 'tool--accent' : ''}`}
      aria-pressed={pressed}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        pressButton(entity.id);
      }}
      onPointerUp={releaseButton}
      onPointerCancel={releaseButton}
      onKeyDown={(event) => isPressKey(event) && !event.repeat && pressButton(entity.id)}
      onKeyUp={(event) => isPressKey(event) && releaseButton()}
      onBlur={releaseButton}
    >
      <Icon name="automation.button" />
      Mantener pulsado
    </button>
  );
}

/** Interruptor o regulador de una pieza. Se puede usar con la máquina en marcha. */
export function ControlField({ entity }: { entity: EntityRecord }) {
  const { control } = getPart(entity.type);
  const value = useWorldStore((state) => controlOf(state.world, entity));
  if (!control) return null;
  const { label, unit, min, max, step } = control;
  if (control.momentary) return <PushButton entity={entity} />;
  if (isSwitch(control)) {
    const closed = value === max;
    return (
      <button
        type="button"
        className={`tool inspector__power ${closed ? 'tool--accent' : ''}`}
        aria-pressed={closed}
        onClick={() => toggleSwitch(entity.id)}
      >
        <Icon name="electric.switch" />
        {control.verbs
          ? switchVerb(control, closed)
          : closed
            ? 'Apagar interruptor'
            : 'Encender interruptor'}
      </button>
    );
  }
  return (
    <fieldset>
      <legend>{label}</legend>
      <input
        type="range"
        className="inspector__range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onPointerDown={beginControl}
        onPointerUp={endControl}
        onPointerCancel={endControl}
        onChange={(event) => setControl(entity.id, Number(event.target.value))}
      />
      <NumberField
        label="Valor"
        unit={unit}
        min={min}
        max={max}
        value={value}
        onCommit={(next) => setControl(entity.id, clamp(next, min, max))}
      />
    </fieldset>
  );
}

const PREFIXES = [
  [1e6, 'M'],
  [1e3, 'k'],
  [1, ''],
  [1e-3, 'm'],
] as const;

/** 0,0012 A → «1,2 mA». */
function format(value: number, unit: string): string {
  const size = Math.abs(value);
  const [factor, prefix] =
    size < 1e-4 ? ([1, ''] as const) : (PREFIXES.find(([f]) => size >= f * 0.9995) ?? PREFIXES[3]);
  const shown = size < 1e-4 ? 0 : value / factor;
  return `${shown.toLocaleString('es', { maximumSignificantDigits: 3 })} ${prefix}${unit}`;
}

const decimal = (value: number, digits: number) =>
  value.toLocaleString('es', { maximumFractionDigits: digits });

/** Lo que se mediría en el recipiente seleccionado. */
export function MixtureFields() {
  const mixture = useSimulationStore((state) => state.mixture);
  if (!mixture) return null;
  const { ph, temperature, volume, gas, hydrogen, metal, boiling, solid } = mixture;
  const carbonic = gas - hydrogen;
  const settled = solid - metal;
  if (volume <= 0) return <p className="inspector__value">Vacío</p>;
  const rows = [
    ['pH', decimal(ph, 1)],
    ['Temperatura', `${decimal(temperature, 1)} °C${boiling ? ', hierve' : ''}`],
    ['Líquido', volume < 1 ? `${decimal(volume * 1000, 0)} mL` : `${decimal(volume, 2)} L`],
    ...(hydrogen > 1e-5 * volume ? [['Burbujea', `${format(hydrogen, 'mol/s')} de H₂`]] : []),
    ...(carbonic > 1e-5 * volume ? [['Burbujea', `${format(carbonic, 'mol/s')} de CO₂`]] : []),
    ...(metal > 1e-3 * volume ? [['Metal', format(metal, 'mol')]] : []),
    ...(settled > 1e-3 * volume ? [['Precipitado', format(settled, 'mol')]] : []),
  ];
  return rows.map(([label, text]) => (
    <p key={`${label}${text!.slice(-3)}`} className="inspector__value">
      <span>{label}</span>
      <strong>{text}</strong>
    </p>
  ));
}

/** Lo que marcarían un caudalímetro y un manómetro en la pieza seleccionada. */
export function FluidReading() {
  const fluid = useSimulationStore((state) => state.fluid);
  if (!fluid) return null;
  const { flow, pressure, volume, level, power, available } = fluid;
  const rows = [
    ...(volume === undefined
      ? []
      : [['Agua', `${decimal(volume * 1000, 1)} L (${decimal((level ?? 0) * 100, 0)} %)`]]),
    [volume === undefined ? 'Caudal' : 'Entra', `${decimal(flow * 1000, 2)} L/s`],
    ['Presión', `${decimal(pressure / 1e5, 2)} bar`],
    ...(power === undefined ? [] : [['Entrega', format(power, 'W')]]),
    ...(available === undefined ? [] : [['Puede dar', format(available, 'W')]]),
  ];
  return rows.map(([label, text]) => (
    <p key={label} className="inspector__value">
      <span>{label}</span>
      <strong>{text}</strong>
    </p>
  ));
}

/** Cuadro de mandos del motor de combustión seleccionado. */
export function EngineFields({ entity }: { entity: EntityRecord }) {
  const engine = useSimulationStore((state) => state.engine);
  if (!engine) return null;
  const { burning, torque, power, co2, choked, speed, angle } = engine;
  const stroke = getPart(entity.type).strokes && describeStroke(angle, speed);
  const rows = [
    ['Eje', `${decimal((speed * 60) / (2 * Math.PI), 0)} rpm`],
    ['Consumo', `${decimal(burning * 3600, 2)} L/h`],
    ['Par', `${decimal(torque, 1)} N·m`],
    ['Entrega', format(power, 'W')],
    ['CO₂ emitido', `${decimal(co2 * 1000, 0)} g`],
  ];
  return (
    <>
      {stroke && <p className="inspector__value">{stroke}.</p>}
      {choked && <p className="inspector__value">Sin aire no arde la gasolina.</p>}
      {rows.map(([label, text]) => (
        <p key={label} className="inspector__value">
          <span>{label}</span>
          <strong>{text}</strong>
        </p>
      ))}
    </>
  );
}

/** h y min que dura la gasolina al ritmo de ahora. */
function lasting(seconds: number): string {
  const minutes = seconds / 60;
  if (minutes < 2) return `${decimal(seconds, 0)} s`;
  if (minutes < 120) return `${decimal(minutes, 0)} min`;
  return `${decimal(minutes / 60, 0)} h`;
}

/** Nivel del depósito seleccionado, y llenarlo. */
export function FuelFields({ entity }: { entity: EntityRecord }) {
  const fuel = useSimulationStore((state) => state.fuel);
  const burning = useSimulationStore((state) => state.engine?.burning ?? 0);
  if (!fuel) return null;
  const { litres, capacity } = fuel;
  return (
    <>
      <p className="inspector__value">
        <span>Gasolina</span>
        <strong>
          {litres > 0
            ? `${decimal(litres, capacity < 2 ? 3 : 2)} de ${decimal(capacity, 2)} L`
            : 'Vacío'}
        </strong>
      </p>
      {burning > 0 && litres > 0 && (
        <p className="inspector__value">
          <span>Le queda para</span>
          <strong>{lasting(litres / burning)}</strong>
        </p>
      )}
      {litres < capacity * 0.999 && (
        <button
          type="button"
          className="tool inspector__power"
          title={
            getPart(entity.type).engine
              ? 'Lo llena de los bidones que haya a menos de 3 m'
              : 'Lo llena hasta arriba'
          }
          onClick={() => useSimulationStore.setState({ refueling: entity.id })}
        >
          <Icon name="fuel.can" />
          {getPart(entity.type).engine ? 'Repostar' : 'Llenar'}
        </button>
      )}
    </>
  );
}

/** Lo que puede dar un enchufe, también con todo detenido. */
export function SupplyRating({ entity }: { entity: EntityRecord }) {
  const supply = supplyOf(entity);
  if (!supply) return null;
  const { voltage, limit } = supply;
  const rows = [
    ['Da', `${decimal(voltage, 0)} V`],
    ['Como mucho', `${decimal(limit, 0)} A, ${decimal(voltage * limit, 0)} W`],
  ];
  return rows.map(([label, text]) => (
    <p key={label} className="inspector__value">
      <span>{label}</span>
      <strong>{text}</strong>
    </p>
  ));
}

/** Solo si la pieza seleccionada se ha estropeado. */
export function RepairButton({ entity }: { entity: EntityRecord }) {
  const broken = useSimulationStore((state) => state.broken);
  if (!broken) return null;
  return (
    <button
      type="button"
      className="tool tool--accent inspector__power"
      title="Arregla la pieza y sus cables sin parar el mecanismo"
      onClick={() => useSimulationStore.setState({ repairing: entity.id })}
    >
      <Icon name="repair" />
      {repairLabel(entity.type)}
    </button>
  );
}

/** Lo que marcarían un voltímetro y un amperímetro en la pieza seleccionada. */
export function LiveReading({ entity }: { entity: EntityRecord }) {
  const reading = useSimulationStore((state) => state.reading);
  if (!reading) {
    const kind = getPart(entity.type).electrical?.(entity.params).model.kind;
    if (kind !== 'solar' && kind !== 'turbine') return null;
    return (
      <p className="inspector__value">
        <span>Entrega</span>
        <strong>0 W: no tiene cables</strong>
      </p>
    );
  }
  const { voltage, current, charge, input, light, waves, board } = reading;
  // Lo suyo sale con lo que mide su pantalla.
  if (board) return null;
  if (waves) return <ScopeFields waves={waves} />;
  const power = voltage * current;
  const supplies = power < 0;
  const rows = [
    ['Tensión', format(voltage, 'V')],
    ['Corriente', format(Math.abs(current), 'A')],
    [supplies ? 'Entrega' : 'Consume', format(Math.abs(power), 'W')],
    ...(light === undefined ? [] : [['Luz que recibe', format(light, 'W/m²')]]),
    ...(input ? [['Toma de la red', format(input.voltage * input.current, 'W')]] : []),
    ...(charge === undefined
      ? []
      : [['Carga', charge.toLocaleString('es', { style: 'percent', maximumFractionDigits: 1 })]]),
  ];
  return (
    <>
      {rows.map(([label, text]) => (
        <p key={label} className="inspector__value">
          <span>{label}</span>
          <strong>{text}</strong>
        </p>
      ))}
    </>
  );
}
