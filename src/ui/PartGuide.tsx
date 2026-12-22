import { guides } from '@/entities/guides';
import { connectionKinds, linkKey } from '@/entities/connections';
import { getPart } from '@/entities/registry';
import { useKeyNames } from '@/state/keys';
import { Icon } from './build/icons';
import { useWording } from '@/ui/useWording';

interface PartGuideProps {
  type: string;
  /** Sin esto no se puede cerrar con el ratón: es una vista previa, o se está a pie. */
  onClose?: () => void;
  exploring?: boolean;
}

/** Ficha de un componente: qué es, cómo se usa, la idea que hay detrás y algo que probar. */
export function PartGuide({ type, onClose, exploring = false }: PartGuideProps) {
  const say = useWording();
  const keyOf = useKeyNames();
  const guide = guides[type];
  if (!guide) return null;
  const link = connectionKinds.find(({ kind }) => linkKey(kind) === type);
  const { name } = link ?? getPart(type);
  const { what, steps, idea, experiment } = guide;
  return (
    <aside
      className={`panel guide ${exploring ? 'guide--exploring' : ''}`}
      aria-label={`Ficha: ${name}`}
      data-preview={!onClose}
    >
      <header className="guide__header">
        <Icon name={type} />
        <h2>{name}</h2>
        {onClose && (
          <button
            type="button"
            className="tool"
            title={`Cerrar la ficha (${keyOf('guide')})`}
            onClick={onClose}
          >
            Cerrar
          </button>
        )}
      </header>
      <p>{say(what)}</p>
      <h3>Cómo se usa</h3>
      <ol>
        {steps.map((step) => (
          <li key={step}>{say(step)}</li>
        ))}
      </ol>
      <h3>La idea</h3>
      <p>{say(idea)}</p>
      <div className="guide__experiment">
        <h3>Experimento</h3>
        <p>{say(experiment)}</p>
      </div>
    </aside>
  );
}
