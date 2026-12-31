import { maxOf } from '@/entities/limits';
import { AMMO, PROJECTILES, TIPS } from '@/entities/ballistics/data';
import { BURSTS, loadOf, usualOf, type LoadKey } from '@/entities/ballistics/load';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { retune, swapTo } from '@/state/editorActions';
import { useSettingsStore } from '@/state/settingsStore';
import { NumberField } from './NumberField';

const decimal = (value: number, digits = 3) =>
  value.toLocaleString('es', { maximumSignificantDigits: digits });

/** La munición de un cañón: una de las comunes, y lo que se le quiera cambiar. También en marcha. */
export function AmmoFields({ entity }: { entity: EntityRecord }) {
  const limits = useSettingsStore((state) => state.limits);
  const load = loadOf(entity.params);
  const { ammo, preset, projectile, powder, length, strain, isUnstable, isChanged } = load;
  const usual = usualOf(preset);
  const speed = ammo.speed * (entity.params.charge! / 100);
  const nowOf = (key: LoadKey) => entity.params[key] || usual[key];
  const { params: specs } = getPart(entity.type);
  const commit = (changes: Partial<Record<LoadKey, number>>) => {
    // Lo que vuelve a ser como venía deja de guardarse.
    const kept = Object.entries(changes).map(([key, value]) => [
      key,
      Math.abs(value - usual[key as LoadKey]) < 1e-6 ? 0 : value,
    ]);
    retune(entity.id, Object.fromEntries(kept) as Record<string, number>);
  };
  const number = (key: LoadKey, unit: string, min: number) => {
    const spec = specs.find((one) => one.key === key)!;
    const max = Math.max(maxOf(entity.type, spec, limits), nowOf(key));
    return (
      <NumberField
        label={spec.label}
        unit={unit}
        min={min}
        max={max}
        value={nowOf(key)}
        onCommit={(value) => commit({ [key]: Math.min(Math.max(value, min), max) })}
      />
    );
  };
  const rows: readonly (readonly [string, string])[] = [
    ['Retroceso', `${decimal((ammo.mass + powder / 3) * speed)} N·s`],
    ['Mide de largo', `${decimal(length * 1000)} mm`],
    ...(powder > 0 ? [['Presión', `${decimal(strain, 2)} veces la suya`] as const] : []),
  ];
  return (
    <>
      <fieldset>
        <legend>Munición{isChanged && ' (a medida)'}</legend>
        <label className="field field--wide">
          <span>Partir de</span>
          <select
            value={entity.params.ammo}
            onChange={({ target }) => swapTo(entity.id, Number(target.value))}
          >
            {AMMO.map(({ name }, i) => (
              <option key={name} value={i}>
                {name}
              </option>
            ))}
          </select>
        </label>
        {number('grams', 'g', 0.05)}
        {number('calibre', 'mm', 1)}
        {preset.powder > 0 && number('powder', 'g', 0.005)}
        {preset.powder > 0 && number('barrel', 'mm', 20)}
        <label className="field field--wide">
          <span>Bala de</span>
          <select
            value={nowOf('projectile')}
            onChange={({ target }) => {
              const next = Number(target.value);
              // Del mismo tamaño: lo que cambia es lo que pesa.
              const ratio = PROJECTILES[next - 1]!.density / projectile.density;
              commit({ projectile: next, grams: nowOf('grams') * ratio });
            }}
          >
            {PROJECTILES.map(({ name }, i) => (
              <option key={name} value={i + 1}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="field field--wide">
          <span>Punta</span>
          <select
            value={nowOf('tip')}
            onChange={({ target }) => commit({ tip: Number(target.value) })}
          >
            {TIPS.map(({ name }, i) => (
              <option key={name} value={i + 1}>
                {name}
              </option>
            ))}
          </select>
        </label>
        {isChanged && (
          <button
            type="button"
            className="tool"
            onClick={() => swapTo(entity.id, entity.params.ammo!)}
          >
            Dejarla como viene
          </button>
        )}
      </fieldset>
      {rows.map(([label, text]) => (
        <p key={label} className="inspector__value">
          <span>{label}</span>
          <strong>{text}</strong>
        </p>
      ))}
      {strain > BURSTS && powder > 0 && (
        <p className="inspector__hint">Un arma de verdad reventaría: este cañón lo aguanta todo.</p>
      )}
      {isUnstable && (
        <p className="inspector__hint">
          Demasiado larga para su calibre: da tumbos, el aire la frena más y entra peor.
        </p>
      )}
    </>
  );
}
