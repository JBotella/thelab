import { useEffect, useRef } from 'react';
import { attempt, chooseMagnitude, useCalculator } from '@/state/calculatorStore';
import { unitOf } from '@/systems/calculator/evaluate';
import { formatNumber } from '@/systems/calculator/format';
import { MAGNITUDES } from '@/systems/calculator/magnitudes';
import { convert, type Quantity } from '@/systems/calculator/units';

/** Un valor en todas las unidades de su magnitud a la vez. */
export function Converter() {
  const { magnitude, amount, unit, mode, history } = useCalculator();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.select(), []);
  const { units } = MAGNITUDES.find(({ name }) => name === magnitude) ?? MAGNITUDES[0]!;
  // En la casilla vale también una cuenta: 3/4, 2,5·10^3.
  const { outcome, error } = attempt(amount, { mode, history });
  const isNumber = outcome?.quantity.dims.every((n) => n === 0) ?? false;
  const from = unitOf(unit);
  const quantity: Quantity | null =
    outcome && isNumber
      ? {
          value: outcome.quantity.value * from.value + (from.offset ?? 0),
          dims: from.dims,
          isPlain: true,
        }
      : null;
  const isTooCold = quantity !== null && magnitude === 'Temperatura' && quantity.value < -1e-9;
  const problem = isTooCold
    ? 'No hay nada más frío que −273,15 °C.'
    : outcome && !isNumber
      ? 'Aquí va solo el número; la unidad se elige al lado.'
      : error;
  return (
    <div className="calculator__body">
      <select
        aria-label="Magnitud"
        value={magnitude}
        onChange={({ target }) => chooseMagnitude(target.value)}
      >
        {MAGNITUDES.map(({ name }) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
      <div className="calculator__from">
        <input
          ref={input}
          className="calculator__input"
          aria-label="Valor"
          autoComplete="off"
          value={amount}
          onChange={({ target }) => useCalculator.setState({ amount: target.value })}
        />
        <select
          aria-label="Unidad"
          value={unit}
          onChange={({ target }) => useCalculator.setState({ unit: target.value })}
        >
          {units.map(([symbol, name]) => (
            <option key={symbol} value={symbol}>
              {symbol} · {name}
            </option>
          ))}
        </select>
      </div>
      {problem || !quantity ? (
        <output className="calculator__error">{problem}</output>
      ) : (
        <ul className="calculator__units">
          {units.map(([symbol, name]) => {
            const value = convert(quantity, unitOf(symbol));
            return (
              <li key={symbol}>
                <button
                  type="button"
                  aria-pressed={symbol === unit}
                  title="Convertir desde aquí"
                  onClick={() =>
                    useCalculator.setState({
                      unit: symbol,
                      amount: String(Number(value.toPrecision(12))).replace('.', ','),
                    })
                  }
                >
                  <strong>
                    {formatNumber(value, 8)} {symbol}
                  </strong>
                  <span>{name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
