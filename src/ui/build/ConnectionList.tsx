import { getConnectionKind, type ConnectionRecord } from '@/entities/connections';
import { clampParam } from '@/entities/params';
import type { EntityRecord } from '@/entities/types';
import { commitConnection, removeConnection } from '@/state/editorActions';
import { useWorldStore } from '@/state/worldStore';
import { Icon } from './icons';
import { NumberField } from './NumberField';

function ConnectionItem({ link, other }: { link: ConnectionRecord; other: string }) {
  const { name, params: specs } = getConnectionKind(link.kind);
  return (
    <li>
      <div className="connection">
        <Icon name={`link.${link.kind}`} />
        <span title={other}>
          {name}: {other}
        </span>
        <button
          type="button"
          className="tool"
          aria-label={`Quitar ${name.toLowerCase()} con ${other}`}
          title="Quitar esta unión"
          onClick={() => removeConnection(link.id)}
        >
          <Icon name="delete" />
        </button>
      </div>
      {specs.map((spec) => (
        <NumberField
          key={spec.key}
          label={spec.label}
          unit={spec.unit}
          min={spec.min}
          max={spec.max}
          value={link.params[spec.key]!}
          onCommit={(value) =>
            commitConnection({
              ...link,
              params: { ...link.params, [spec.key]: clampParam(spec, value) },
            })
          }
        />
      ))}
    </li>
  );
}

/** Uniones de una pieza, con sus ajustes. */
export function ConnectionList({ entity }: { entity: EntityRecord }) {
  const { entities, connections } = useWorldStore((state) => state.world);
  const links = Object.values(connections).filter(({ a, b }) => a === entity.id || b === entity.id);
  if (links.length === 0) return null;
  return (
    <fieldset>
      <legend>Uniones</legend>
      <ul className="connections">
        {links.map((link) => {
          const other = link.a === entity.id ? link.b : link.a;
          const name = other === null ? 'escenario' : (entities[other]?.name ?? '');
          return <ConnectionItem key={link.id} link={link} other={name} />;
        })}
      </ul>
    </fieldset>
  );
}
