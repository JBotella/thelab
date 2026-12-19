import type { KeyboardEvent } from 'react';
import { clamp } from '@/core/math';
import { getPart, repairLabel } from '@/entities/registry';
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
import { useSimulationStore } from '@/state/simulationStore';
import { useWorldStore } from '@/state/worldStore';
import { controlOf } from '@/systems/electricity/terminals';
import { Icon } from './icons';
import { NumberField } from './NumberField';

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
        {closed ? 'Apagar interruptor' : 'Encender interruptor'}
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
        label="Salida"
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

/** Lo que marcarían un caudalímetro y un manómetro en la pieza seleccionada. */
export function FluidReading() {
  const fluid = useSimulationStore((state) => state.fluid);
  if (!fluid) return null;
  const { flow, pressure, volume, level } = fluid;
  const number = (value: number, digits: number) =>
    value.toLocaleString('es', { maximumFractionDigits: digits });
  const rows = [
    ...(volume === undefined
      ? []
      : [['Agua', `${number(volume * 1000, 1)} L (${number((level ?? 0) * 100, 0)} %)`]]),
    [volume === undefined ? 'Caudal' : 'Entra', `${number(flow * 1000, 2)} L/s`],
    ['Presión', `${number(pressure / 1e5, 2)} bar`],
  ];
  return rows.map(([label, text]) => (
    <p key={label} className="inspector__value">
      <span>{label}</span>
      <strong>{text}</strong>
    </p>
  ));
}

/** Lo que marcarían un voltímetro y un amperímetro en la pieza seleccionada. */
export function LiveReading({ entity }: { entity: EntityRecord }) {
  const reading = useSimulationStore((state) => state.reading);
  if (!reading) return null;
  const { voltage, current, charge, input, broken } = reading;
  const power = voltage * current;
  const supplies = power < 0;
  const rows = [
    ['Tensión', format(voltage, 'V')],
    ['Corriente', format(Math.abs(current), 'A')],
    [supplies ? 'Entrega' : 'Consume', format(Math.abs(power), 'W')],
    ...(input ? [['Toma de la red', format(input.voltage * input.current, 'W')]] : []),
    ...(charge === undefined
      ? []
      : [['Carga', charge.toLocaleString('es', { style: 'percent', maximumFractionDigits: 1 })]]),
  ];
  return (
    <>
      {broken && (
        <button
          type="button"
          className="tool tool--accent inspector__power"
          title="Arregla la pieza y sus cables sin parar el mecanismo"
          onClick={() => useSimulationStore.setState({ repairing: entity.id })}
        >
          <Icon name="repair" />
          {repairLabel(entity.type)}
        </button>
      )}
      {rows.map(([label, text]) => (
        <p key={label} className="inspector__value">
          <span>{label}</span>
          <strong>{text}</strong>
        </p>
      ))}
    </>
  );
}
