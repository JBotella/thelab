import type { EntityRecord } from '@/entities/types';
import { forgetRecords, recordKey, useRecordStore } from '@/state/recordStore';
import { useWorldStore } from '@/state/worldStore';
import { describeBest, KINDS } from '@/ui/SprintPanel';
import { describeJump } from '@/ui/JumpPanel';
import { describeSled } from '@/ui/SledPanel';
import { Icon } from './icons';

const Group = ({ label, rows }: { label: string; rows: readonly [string, string][] }) => (
  <>
    <p className="inspector__group">{label}</p>
    {rows.map(([what, text]) => (
      <p key={what} className="inspector__value">
        <span>{what}</span>
        <strong>{text}</strong>
      </p>
    ))}
  </>
);

/** Mejores marcas del coche, el avión o el dron seleccionado. */
export function RecordFields({ entity }: { entity: EntityRecord }) {
  const key = useWorldStore(({ world }) => recordKey(world.id, entity.id));
  const records = useRecordStore(({ cars }) => cars[key]);
  if (!records) return null;
  return (
    <fieldset>
      <legend>Marcas</legend>
      {records.jump && <Group label="Mejor salto" rows={describeJump(records.jump)} />}
      {records.rings !== undefined && (
        <Group
          label="Circuito de aros"
          rows={[
            [
              'Mejor vuelta',
              `${records.rings.toLocaleString('es', { maximumFractionDigits: 2 })} s`,
            ],
          ]}
        />
      )}
      {records.sled && <Group label="Vía de cohetes" rows={describeSled(records.sled)} />}
      {KINDS.map(([kind, label]) => {
        const best = records[kind];
        return best && <Group key={kind} label={label} rows={describeBest(best)} />;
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
