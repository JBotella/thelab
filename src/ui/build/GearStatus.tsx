import { gearContacts } from '@/editor/gearing';
import type { EntityRecord } from '@/entities/types';
import { meshGears } from '@/state/editorActions';
import { useWorldStore } from '@/state/worldStore';
import { rotorOf } from '@/systems/mechanics/transmission';

const FLAWS = {
  teeth: 'Sus dientes son de distinto tamaño (módulo): en una máquina de verdad se atascarían.',
  near: 'Están demasiado cerca.',
  far: 'Están algo separados: solo se tocan por las puntas.',
} as const;

const format = (value: number) => value.toLocaleString('es', { maximumFractionDigits: 2 });

/** A qué engranajes mueve el seleccionado y, si el encaje no es bueno, por qué y cómo arreglarlo. */
export function GearStatus({ entity }: { entity: EntityRecord }) {
  const entities = useWorldStore((state) => state.world.entities);
  if (rotorOf(entity)?.kind !== 'gear') return null;
  const contacts = gearContacts(entity, Object.values(entities));
  return (
    <div className="gears">
      {contacts.length === 0 && <p>No toca ningún otro engranaje.</p>}
      {contacts.map(({ other, turns, ratio, flaw }) => (
        <div key={other.id} className={flaw ? 'gears__flaw' : undefined}>
          <p>
            {turns
              ? `Engrana con ${other.name} (${other.params.teeth} dientes): por cada vuelta de este, el otro da ${format(ratio)}.`
              : `Pisa a ${other.name} y no puede moverlo.`}{' '}
            {flaw && FLAWS[flaw]}
          </p>
          {flaw && (
            <button
              type="button"
              className="tool tool--accent"
              onClick={() => meshGears(entity.id, other.id)}
            >
              Encajar
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
