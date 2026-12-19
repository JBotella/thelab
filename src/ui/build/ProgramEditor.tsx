import {
  DEFAULT_PROGRAM,
  INPUTS,
  MAX_CONDITIONS,
  OUTPUTS,
  RULE_MODES,
  SECONDS_RANGE,
  SIGNALS,
  type Condition,
  type Rule,
  type RuleMode,
  type Signal,
} from '@/entities/program';
import { clamp } from '@/core/math';
import type { EntityRecord } from '@/entities/types';
import { setProgram } from '@/state/editorActions';
import { useSimulationStore } from '@/state/simulationStore';
import { useWorldStore } from '@/state/worldStore';
import { NumberField } from './NumberField';

/** Piloto con el estado de una señal. */
function SignalLight({ signal, on }: { signal: Signal; on: boolean }) {
  return (
    <span className={`signal ${on ? 'signal--on' : ''}`} title={on ? 'Encendida' : 'Apagada'}>
      {signal}
    </span>
  );
}

function ConditionRow({
  condition,
  onChange,
  onRemove,
}: {
  condition: Condition;
  onChange: (condition: Condition) => void;
  onRemove: () => void;
}) {
  return (
    <div className="rule__condition">
      <select
        aria-label="Señal"
        value={condition.signal}
        onChange={(event) => onChange({ ...condition, signal: event.target.value as Signal })}
      >
        {SIGNALS.map((signal) => (
          <option key={signal}>{signal}</option>
        ))}
      </select>
      <select
        aria-label="Estado"
        value={condition.on ? 'on' : 'off'}
        onChange={(event) => onChange({ ...condition, on: event.target.value === 'on' })}
      >
        <option value="on">encendida</option>
        <option value="off">apagada</option>
      </select>
      <button type="button" className="tool" title="Quitar condición" onClick={onRemove}>
        ×
      </button>
    </div>
  );
}

function RuleFields({
  signal,
  rule,
  on,
  onChange,
}: {
  signal: Signal;
  rule: Rule;
  on: boolean;
  onChange: (rule: Rule) => void;
}) {
  const { mode, conditions, match, seconds } = rule;
  const timed = RULE_MODES.some((known) => known.mode === mode && known.timed);
  const setConditions = (next: readonly Condition[]) => onChange({ ...rule, conditions: next });
  return (
    <fieldset className="rule">
      <legend>
        Salida <SignalLight signal={signal} on={on} />
      </legend>
      <select
        aria-label={`Qué hace ${signal}`}
        value={mode}
        onChange={(event) => onChange({ ...rule, mode: event.target.value as RuleMode })}
      >
        {RULE_MODES.map((known) => (
          <option key={known.mode} value={known.mode}>
            {known.label}
          </option>
        ))}
      </select>
      {mode !== 'off' && (
        <>
          {conditions.length === 0 && <p className="rule__always">Sin condiciones: siempre.</p>}
          {conditions.map((condition, index) => (
            <ConditionRow
              // Son posiciones de una lista corta, sin identidad propia.
              key={index}
              condition={condition}
              onChange={(next) =>
                setConditions(conditions.map((old, i) => (i === index ? next : old)))
              }
              onRemove={() => setConditions(conditions.filter((_, i) => i !== index))}
            />
          ))}
          {conditions.length > 1 && (
            <select
              aria-label="Cómo se combinan"
              value={match}
              onChange={(event) =>
                onChange({ ...rule, match: event.target.value === 'any' ? 'any' : 'all' })
              }
            >
              <option value="all">Se cumplen todas</option>
              <option value="any">Basta con una</option>
            </select>
          )}
          {conditions.length < MAX_CONDITIONS && (
            <button
              type="button"
              className="tool rule__add"
              onClick={() => setConditions([...conditions, { signal: 'E1', on: true }])}
            >
              + Condición
            </button>
          )}
          {timed && (
            <NumberField
              label="Tiempo"
              unit="s"
              min={SECONDS_RANGE[0]}
              max={SECONDS_RANGE[1]}
              value={seconds}
              onCommit={(value) => onChange({ ...rule, seconds: clamp(value, ...SECONDS_RANGE) })}
            />
          )}
        </>
      )}
    </fieldset>
  );
}

/** Programa de un microcontrolador: una regla por salida. Se puede cambiar en marcha. */
export function ProgramEditor({ entity }: { entity: EntityRecord }) {
  const program = useWorldStore((state) => state.world.programs[entity.id] ?? DEFAULT_PROGRAM);
  const signals = useSimulationStore((state) => state.reading?.signals);
  return (
    <section className="program" aria-label="Programa">
      <p className="program__inputs">
        Entradas
        {INPUTS.map((signal, i) => (
          <SignalLight key={signal} signal={signal} on={signals?.[i] ?? false} />
        ))}
      </p>
      {OUTPUTS.map((signal, i) => (
        <RuleFields
          key={signal}
          signal={signal}
          rule={program[i]!}
          on={signals?.[INPUTS.length + i] ?? false}
          onChange={(rule) =>
            setProgram(
              entity.id,
              program.map((old, k) => (k === i ? rule : old)),
            )
          }
        />
      ))}
    </section>
  );
}
