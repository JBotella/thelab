import { Fragment } from 'react';
import type { EntityRecord } from '@/entities/types';
import { getPart } from '@/entities/registry';
import { forgetRecords, recordKey, useRecordStore } from '@/state/recordStore';
import { useWorldStore } from '@/state/worldStore';
import { describeBest, KINDS } from '@/ui/SprintPanel';
import { Icon } from './icons';

/** Mejores marcas en la recta del coche seleccionado. */
export function RecordFields({ entity }: { entity: EntityRecord }) {
  const key = useWorldStore(({ world }) => recordKey(world.id, entity.id));
  const records = useRecordStore(({ cars }) => cars[key]);
  if (!getPart(entity.type).vehicle || !records) return null;
  return (
    <fieldset>
      <legend>Marcas en la recta</legend>
      {KINDS.map(([kind, label]) => {
        const best = records[kind];
        return (
          best && (
            <Fragment key={kind}>
              <p className="inspector__group">{label}</p>
              {describeBest(best).map(([what, text]) => (
                <p key={what} className="inspector__value">
                  <span>{what}</span>
                  <strong>{text}</strong>
                </p>
              ))}
            </Fragment>
          )
        );
      })}
      <button
        type="button"
        className="tool inspector__power"
        title="No se puede deshacer"
        onClick={() => forgetRecords(key)}
      >
        <Icon name="delete" />
        Borrar las marcas
      </button>
    </fieldset>
  );
}
