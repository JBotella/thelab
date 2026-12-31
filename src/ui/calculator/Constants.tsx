import { useCalculator } from '@/state/calculatorStore';
import { CONSTANTS } from '@/systems/calculator/evaluate';
import { formatNumber } from '@/systems/calculator/format';

const LISTED = CONSTANTS.map((constant) => {
  const unit = constant.unit.replace('^2', '²').replace('^2', '²').replace('^4', '⁴');
  return { ...constant, shown: `${formatNumber(constant.value)} ${unit.replaceAll(' ', '·')}` };
});

/** Constantes de la física: al pulsarlas, van a la cuenta. */
export function Constants() {
  return (
    <div className="calculator__body">
      <ul className="calculator__units">
        {LISTED.map(({ id, name, symbol, shown }) => (
          <li key={id}>
            <button
              type="button"
              title={`Ponerla en la cuenta: se escribe ${id}`}
              onClick={() =>
                useCalculator.setState(({ draft }) => ({
                  tab: 'sums',
                  draft: draft && !/[\s(]$/.test(draft) ? `${draft} ${id}` : draft + id,
                }))
              }
            >
              <strong>
                {symbol} = {shown}
              </strong>
              <span>
                {name} · <kbd>{id}</kbd>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
