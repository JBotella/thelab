import { anglesFromQuat, degToRad, quatFromAngles, radToDeg, type Vec3 } from '@/core/math';
import { resizeEntity } from '@/editor/transform';
import { getPart } from '@/entities/registry';
import type { EntityRecord, ParamSpec } from '@/entities/types';
import { commitEntities } from '@/state/editorActions';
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
  if (specs.length === 0) return null;
  return (
    <fieldset>
      <legend>{title}</legend>
      {specs.map(({ key, label, unit, min, max }) => (
        <NumberField
          key={key}
          label={label}
          unit={unit}
          min={min}
          max={max}
          value={entity.params[key]!}
          onCommit={(value) => commitEntities([resizeEntity(entity, { [key]: value })])}
        />
      ))}
    </fieldset>
  );
}

/** Propiedades numéricas de una sola pieza. */
export function EntityFields({ entity }: { entity: EntityRecord }) {
  const { transform } = entity;
  const { params: specs } = getPart(entity.type);
  const isSize = ({ unit }: ParamSpec) => unit === 'm' || unit === '';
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
