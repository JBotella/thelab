import { useEffect, useRef } from 'react';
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

/** px de una línea: algunos navegadores cuentan la rueda en líneas. */
const LINE = 20;

/** Ficha de un componente: qué es, cómo se usa, la idea que hay detrás y algo que probar. */
export function PartGuide({ type, onClose, exploring = false }: PartGuideProps) {
  const say = useWording();
  const keyOf = useKeyNames();
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!exploring) return;
    // A pie no hay cursor: con la ficha abierta, la rueda la recorre en vez de acercar la vista.
    const onWheel = (event: WheelEvent) => {
      const shown = panel.current;
      if (!shown || shown.scrollHeight <= shown.clientHeight) return;
      event.stopImmediatePropagation();
      shown.scrollBy({ top: event.deltaY * (event.deltaMode === 1 ? LINE : 1) });
    };
    window.addEventListener('wheel', onWheel, true);
    return () => window.removeEventListener('wheel', onWheel, true);
  }, [exploring]);
  const guide = guides[type];
  if (!guide) return null;
  const link = connectionKinds.find(({ kind }) => linkKey(kind) === type);
  const { name } = link ?? getPart(type);
  const { what, steps, idea, experiment } = guide;
  return (
    <aside
      ref={panel}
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
      {exploring && (
        <p className="guide__keys">
          <kbd>Rueda</kbd> subir y bajar <kbd>{keyOf('guide')}</kbd> cerrar
        </p>
      )}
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
