import { getConnectionKind, linkedPieces, type ConnectionRecord } from '@/entities/connections';
import { clampParam } from '@/entities/params';
import type { EntityRecord } from '@/entities/types';
import { commitConnection, removeConnection } from '@/state/editorActions';
import { useSimulationStore } from '@/state/simulationStore';
import { useWorldStore } from '@/state/worldStore';
import { Icon } from './icons';
import { NumberField } from './NumberField';

/** Lo que aguanta una cuerda mientras funciona. */
function RopeTension({ link }: { link: ConnectionRecord }) {
  const reading = useSimulationStore((state) => state.ropes[link.id]);
  if (!reading) return null;
  const { tension, broken } = reading;
  const share = Math.min(1, tension / link.params.strength!);
  return (
    <p
      className={broken ? 'connection__reading connection__reading--broken' : 'connection__reading'}
    >
      {broken
        ? 'Rota: tiraron de ella más de lo que aguanta.'
        : `Tensión: ${Math.round(tension)} N (${(tension / 9.81).toFixed(1)} kg), ${Math.round(share * 100)} % de su carga de rotura`}
    </p>
  );
}

function ConnectionItem({
  link,
  other,
  running,
}: {
  link: ConnectionRecord;
  other: string;
  running: boolean;
}) {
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
      {link.kind === 'rope' && <RopeTension link={link} />}
      {(running ? [] : specs).map((spec) => (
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

/** Uniones de una pieza, con sus ajustes; en marcha solo se pueden quitar. */
export function ConnectionList({ entity, running }: { entity: EntityRecord; running: boolean }) {
  const { entities, connections } = useWorldStore((state) => state.world);
  const links = Object.values(connections).filter((link) => linkedPieces(link).includes(entity.id));
  if (links.length === 0) return null;
  return (
    <fieldset>
      <legend>Uniones</legend>
      <ul className="connections">
        {links.map((link) => {
          const other = link.a === entity.id ? link.b : link.a;
          const ends = [link.a, link.b].map((id) =>
            id === null ? 'escenario' : (entities[id]?.name ?? ''),
          );
          const pulleys = link.route?.length ?? 0;
          const name =
            link.kind === 'rope'
              ? `${ends.join(' → ')}${pulleys ? ` (por ${pulleys === 1 ? 'una polea' : `${pulleys} poleas`})` : ''}`
              : other === null
                ? 'escenario'
                : (entities[other]?.name ?? '');
          return <ConnectionItem key={link.id} link={link} other={name} running={running} />;
        })}
      </ul>
    </fieldset>
  );
}
