import { useState } from 'react';
import { actionIds, isAssignable, KEY_ACTIONS, type ActionId } from '@/core/keys';
import { changeKey, resetKeys, useKeyNames } from '@/state/keys';

const GROUPS = [
  { place: 'both', title: 'Siempre' },
  { place: 'explore', title: 'A pie' },
  { place: 'drive', title: 'En el coche' },
  { place: 'plane', title: 'En un avión, con palanca' },
  { place: 'pilot', title: 'Con el mando de un dron' },
  { place: 'build', title: 'Construyendo' },
] as const;

/** Teclas a elegir: se pulsa la acción y después la tecla nueva. */
export function KeySettings() {
  const [waiting, setWaiting] = useState<ActionId | null>(null);
  const [refused, setRefused] = useState(false);
  const nameOf = useKeyNames();

  const wait = (action: ActionId | null) => {
    setWaiting(action);
    setRefused(false);
  };

  return (
    <>
      <p className="settings__note" role="status">
        {refused
          ? 'Esa tecla es fija y no se puede usar. Prueba con otra.'
          : 'Pulsa una acción y después su tecla nueva. Si ya se usaba, se intercambian.'}
      </p>
      {GROUPS.map(({ place, title }) => (
        <section key={place}>
          <h3 className="settings__group">{title}</h3>
          <div className="settings__keys">
            {actionIds
              .filter((id) => KEY_ACTIONS[id].place === place)
              .map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={waiting === id}
                  // El panel no se cierra con Esc mientras se espera una tecla.
                  data-waiting={waiting === id || undefined}
                  onClick={(event) => {
                    event.currentTarget.focus();
                    wait(waiting === id ? null : id);
                  }}
                  onBlur={() => waiting === id && wait(null)}
                  onKeyDown={(event) => {
                    if (waiting !== id) return;
                    event.preventDefault();
                    event.stopPropagation();
                    if (event.code === 'Escape') return wait(null);
                    if (!isAssignable(event.code)) return setRefused(true);
                    changeKey(id, event.code);
                    wait(null);
                  }}
                >
                  {KEY_ACTIONS[id].name}
                  <kbd>{waiting === id ? '…' : nameOf(id)}</kbd>
                </button>
              ))}
          </div>
        </section>
      ))}
      <p className="settings__note">
        Las flechas también mueven. Son fijas Esc, Supr, los números y las combinaciones con Ctrl.
      </p>
      <button type="button" className="settings__reset" onClick={resetKeys}>
        Teclas de entrada
      </button>
    </>
  );
}
