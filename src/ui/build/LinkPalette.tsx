import { connectionKinds } from '@/entities/connections';
import { setLinkKind } from '@/state/editorActions';
import { useEditorStore } from '@/state/editorStore';
import { Icon } from './icons';

/** Tipos de unión, mientras está activa la herramienta Unir. */
export function LinkPalette() {
  const linkKind = useEditorStore((state) => state.linkKind);
  return (
    <div className="panel link-palette" role="group" aria-label="Tipo de unión">
      {connectionKinds.map(({ kind, name, description }) => (
        <button
          key={kind}
          type="button"
          className="tool"
          aria-pressed={kind === linkKind}
          title={description}
          onClick={() => setLinkKind(kind)}
        >
          <Icon name={`link.${kind}`} />
          {name}
        </button>
      ))}
    </div>
  );
}
