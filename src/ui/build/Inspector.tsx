import { useState } from 'react';
import { anglesFromQuat, degToRad, quatFromAngles, radToDeg, type Vec3 } from '@/core/math';
import { resizeEntity } from '@/editor/transform';
import { getEntityMass } from '@/entities/mass';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { buildableMaterials, type MaterialId } from '@/materials/catalog';
import { commitEntities, deleteSelection, duplicateSelection } from '@/state/editorActions';
import { useSelected } from '@/state/editorStore';
import { useSimulationStore } from '@/state/simulationStore';
import { Icon } from './icons';
import { NumberField } from './NumberField';

const AXES = ['X', 'Y', 'Z'] as const;

const formatMass = (kg: number) =>
  kg >= 1000
    ? `${(kg / 1000).toLocaleString('es', { maximumFractionDigits: 2 })} t`
    : `${kg.toLocaleString('es', { maximumSignificantDigits: 3 })} kg`;

const replaceAxis = (vector: Vec3, axis: number, value: number) =>
  vector.map((old, i) => (i === axis ? value : old)) as unknown as Vec3;

function NameField({ entity }: { entity: EntityRecord }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    const name = draft?.trim();
    setDraft(null);
    if (name && name !== entity.name) commitEntities([{ ...entity, name }]);
  };
  return (
    <input
      className="inspector__name"
      aria-label="Nombre"
      maxLength={60}
      value={draft ?? entity.name}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
    />
  );
}

function EntityFields({ entity }: { entity: EntityRecord }) {
  const { params, transform } = entity;
  const degrees = anglesFromQuat(transform.rotation).map(radToDeg) as unknown as Vec3;
  const setTransform = (changes: Partial<typeof transform>) =>
    commitEntities([{ ...entity, transform: { ...transform, ...changes } }]);

  return (
    <>
      <fieldset>
        <legend>Dimensiones</legend>
        {getPart(entity.type).params.map(({ key, label, unit }) => (
          <NumberField
            key={key}
            label={label}
            unit={unit}
            value={params[key]!}
            onCommit={(value) => commitEntities([resizeEntity(entity, { [key]: value })])}
          />
        ))}
      </fieldset>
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

function LiveMotion() {
  const motion = useSimulationStore((state) => state.motion);
  if (!motion) return null;
  const format = (value: number) =>
    value.toLocaleString('es', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (
    <>
      <p className="inspector__value">
        <span>Velocidad</span>
        <strong>{format(motion.speed)} m/s</strong>
      </p>
      {AXES.map((axis, i) => (
        <p key={axis} className="inspector__value">
          <span>Posición {axis}</span>
          <strong>{format(motion.position[i as 0])} m</strong>
        </p>
      ))}
    </>
  );
}

export function Inspector() {
  const stopped = useSimulationStore((state) => state.phase === 'stopped');
  const selected = useSelected();
  const [first] = selected;
  if (!first) return null;

  const sameMaterial = selected.every((entity) => entity.materialId === first.materialId);
  const mass = selected.reduce((sum, entity) => sum + getEntityMass(entity), 0);
  const anchored = selected.every((entity) => entity.anchored);
  const setMaterial = (materialId: MaterialId) =>
    commitEntities(selected.map((entity) => ({ ...entity, materialId })));

  return (
    <aside className="panel inspector" aria-label="Propiedades">
      {selected.length === 1 && stopped ? (
        <NameField key={`name-${first.id}`} entity={first} />
      ) : (
        <h2 className="inspector__name">
          {selected.length === 1 ? first.name : `${selected.length} piezas`}
        </h2>
      )}
      <label className="field field--wide">
        <span>Material</span>
        <select
          disabled={!stopped}
          value={sameMaterial ? first.materialId : ''}
          onChange={(event) => setMaterial(event.target.value as MaterialId)}
        >
          {!sameMaterial && (
            <option value="" disabled>
              Varios
            </option>
          )}
          {buildableMaterials.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <p className="inspector__value">
        <span>Masa</span>
        <strong>{formatMass(mass)}</strong>
      </p>
      <label className="inspector__check">
        <input
          type="checkbox"
          disabled={!stopped}
          checked={anchored}
          onChange={() =>
            commitEntities(selected.map((entity) => ({ ...entity, anchored: !anchored })))
          }
        />
        Fija: no se mueve al simular
      </label>
      {!stopped && <LiveMotion />}
      {stopped && selected.length === 1 && (
        <EntityFields key={`fields-${first.id}`} entity={first} />
      )}
      {stopped && (
        <div className="inspector__actions">
          <button
            type="button"
            className="tool"
            title="Duplicar (Ctrl+D)"
            onClick={duplicateSelection}
          >
            <Icon name="duplicate" />
            Duplicar
          </button>
          <button type="button" className="tool" title="Eliminar (Supr)" onClick={deleteSelection}>
            <Icon name="delete" />
            Eliminar
          </button>
        </div>
      )}
    </aside>
  );
}
