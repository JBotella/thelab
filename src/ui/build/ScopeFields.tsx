import { useEffect, useRef } from 'react';
import { CHANNEL_COLORS, drawScope } from '@/engine/rendering/scopeScreen';
import type { Waves } from '@/systems/electricity/devices';
import { measureWave } from '@/systems/electricity/waveform';

const volts = (value: number) => `${value.toLocaleString('es', { maximumFractionDigits: 1 })} V`;

/** La pantalla del osciloscopio seleccionado, en grande, con las medidas de cada canal. */
export function ScopeFields({ waves }: { waves: Waves }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) drawScope(ref.current, waves);
  }, [waves]);
  return (
    <figure className="scope">
      <canvas ref={ref} className="scope__screen" width={480} height={300} />
      <figcaption>
        <table className="scope__table">
          <thead>
            <tr>
              <th>Canal</th>
              <th>Máx.</th>
              <th>Mín.</th>
              <th>Eficaz</th>
            </tr>
          </thead>
          <tbody>
            {waves.channels.map((samples, i) => {
              const { max, min, rms } = measureWave(samples);
              return (
                <tr key={i}>
                  <th style={{ color: CHANNEL_COLORS[i] }}>{i + 1}</th>
                  <td>{volts(max)}</td>
                  <td>{volts(min)}</td>
                  <td>{volts(rms)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </figcaption>
    </figure>
  );
}
