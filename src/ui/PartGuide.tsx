import { guides } from '@/entities/guides';
import { connectionKinds, linkKey } from '@/entities/connections';
import { getPart } from '@/entities/registry';
import { Icon } from './build/icons';

interface PartGuideProps {
  type: string;
  /** Sin esto no se puede cerrar con el ratón: es una vista previa, o se está a pie. */
  onClose?: () => void;
  exploring?: boolean;
}

/** Con espacios que no se parten, una fórmula no queda repartida entre dos líneas. */
const whole = (text: string) => text.replace(/ ([·=/<>×+]) /g, '\u00a0$1\u00a0');

/** Ficha de un componente: qué es, cómo se usa, la idea que hay detrás y algo que probar. */
export function PartGuide({ type, onClose, exploring = false }: PartGuideProps) {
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
          <button type="button" className="tool" title="Cerrar la ficha (H)" onClick={onClose}>
            Cerrar
          </button>
        )}
      </header>
      <p>{whole(what)}</p>
      <h3>Cómo se usa</h3>
      <ol>
        {steps.map((step) => (
          <li key={step}>{whole(step)}</li>
        ))}
      </ol>
      <h3>La idea</h3>
      <p>{whole(idea)}</p>
      <div className="guide__experiment">
        <h3>Experimento</h3>
        <p>{whole(experiment)}</p>
      </div>
    </aside>
  );
}
