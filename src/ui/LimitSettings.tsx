import { LIMITS, limitKey, maxOf, specOf } from '@/entities/limits';
import { changeLimit, resetLimits, useSettingsStore } from '@/state/settingsStore';
import { NumberField } from './build/NumberField';

const number = (value: number) => value.toLocaleString('es', { maximumFractionDigits: 2 });

/** Hasta dónde deja llegar el inspector con lo más potente. */
export function LimitSettings() {
  const limits = useSettingsStore((state) => state.limits);
  return (
    <>
      <p className="settings__note">
        Lo máximo que se puede poner en el inspector. Son de este equipo, y las piezas ya colocadas
        no cambian.
      </p>
      {LIMITS.map((limit) => {
        const spec = specOf(limit);
        return (
          <div key={limitKey(limit.type, limit.key)} className="settings__limit">
            <NumberField
              label={limit.label}
              unit={spec.unit}
              min={spec.min}
              max={spec.ceiling!}
              value={maxOf(limit.type, spec, limits)}
              onCommit={(value) => changeLimit(limit.type, spec, value)}
            />
            <small>
              De serie, {number(spec.max)}. Como mucho, {number(spec.ceiling!)}.
            </small>
          </div>
        );
      })}
      <button type="button" className="settings__reset" onClick={resetLimits}>
        Límites de serie
      </button>
    </>
  );
}
