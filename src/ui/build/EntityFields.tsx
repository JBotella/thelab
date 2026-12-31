import { anglesFromQuat, degToRad, quatFromAngles, radToDeg, type Vec3 } from '@/core/math';
import { resizeEntity } from '@/editor/transform';
import { maxOf } from '@/entities/limits';
import { getPart } from '@/entities/registry';
import type { EntityRecord, ParamSpec } from '@/entities/types';
import { commitEntities } from '@/state/editorActions';
import { useSettingsStore } from '@/state/settingsStore';
import { NumberField } from './NumberField';

const AXES = ['X', 'Y', 'Z'] as const;

const replaceAxis = (vector: Vec3, axis: number, value: number) =>
  vector.map((old, i) => (i === axis ? value : old)) as unknown as Vec3;

function ParamGroup({
  title,
  specs,
  entity,
}: {
  title: string;
  specs: readonly ParamSpec[];
  entity: EntityRecord;
}) {
  const limits = useSettingsStore((state) => state.limits);
  if (specs.length === 0) return null;
  return (
    <fieldset>
      <legend>{title}</legend>
      {specs.map((spec) => {
        const { key, label, unit, min, options } = spec;
        // Lo que ya pasaba del máximo se queda como está.
        const max = Math.max(maxOf(entity.type, spec, limits), entity.params[key]!);
        const commit = (value: number) =>
          commitEntities([resizeEntity(entity, { [key]: Math.min(value, max) })]);
        if (options) {
          return (
            <label key={key} className="field field--wide">
              <span>{label}</span>
              <select
                value={entity.params[key]}
                onChange={(event) => commit(Number(event.target.value))}
              >
                {options.map((option, index) => (
                  <option key={option} value={index}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
          );
        }
        return (
          <NumberField
            key={key}
            label={label}
            unit={unit}
            min={min}
            max={max}
            value={entity.params[key]!}
            onCommit={commit}
          />
        );
      })}
    </fieldset>
  );
}

/** Propiedades numéricas de una sola pieza. */
export function EntityFields({ entity }: { entity: EntityRecord }) {
  const { transform } = entity;
  const { params: every, swaps } = getPart(entity.type);
  // Una opción que se puede retocar tiene su propio panel.
  const isTuned = every.some(({ tunes }) => tunes);
  const specs = every.filter(({ key, tunes }) => !tunes && !(isTuned && key === swaps));
  const isSize = ({ unit, options, reach }: ParamSpec) =>
    (unit === 'm' || unit === '') && !options && !reach;
  const degrees = anglesFromQuat(transform.rotation).map(radToDeg) as unknown as Vec3;
  const setTransform = (changes: Partial<typeof transform>) =>
    commitEntities([{ ...entity, transform: { ...transform, ...changes } }]);

  return (
    <>
      <ParamGroup
        title="Funcionamiento"
        specs={specs.filter((spec) => !isSize(spec))}
        entity={entity}
      />
      <ParamGroup title="Dimensiones" specs={specs.filter(isSize)} entity={entity} />
      <fieldset>
        <legend>Posición</legend>
        {AXES.map((label, axis) => (
          <NumberField
            key={label}
            label={label}
            unit="m"
            value={transform.position[axis as 0]}
            onCommit={(value) =>
              setTransform({ position: replaceAxis(transform.position, axis, value) })
            }
          />
        ))}
      </fieldset>
      <fieldset>
        <legend>Rotación</legend>
        {AXES.map((label, axis) => (
          <NumberField
            key={label}
            label={label}
            unit="°"
            value={degrees[axis as 0]}
            onCommit={(value) => {
              const angles = replaceAxis(degrees, axis, value).map(degToRad) as unknown as Vec3;
              setTransform({ rotation: quatFromAngles(angles) });
            }}
          />
        ))}
      </fieldset>
    </>
  );
}
