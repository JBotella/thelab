import { type KeyboardEvent } from 'react';
import { changeRig, useRig } from '@/state/rigStore';
import {
  adviceOf,
  AIRS,
  APPARENTS,
  BARLOWS,
  EYEPIECES,
  LIMITS,
  MODELS,
  opticsOf,
  SKIES,
  TUBES,
  type Rig,
  type TubeKind,
} from '@/systems/astronomy/optics';
import { ARCSECOND } from '@/systems/astronomy/telescope';

const decimal = (value: number, digits: number) =>
  value.toLocaleString('es', { maximumFractionDigits: digits, useGrouping: 'always' });

function Millimeters({ label, field }: { label: string; field: 'aperture' | 'focal' }) {
  const value = useRig(({ rig }) => rig[field]);
  const [low, high] = LIMITS[field];
  const set = (text: string) => changeRig({ [field]: text === '' ? NaN : Number(text) });
  return (
    <label>
      {label}
      <input
        // Al cambiar de modelo se escribe el dato nuevo.
        key={value}
        type="number"
        min={low}
        max={high}
        defaultValue={value}
        onBlur={(event) => {
          set(event.target.value);
          event.target.value = String(useRig.getState().rig[field]);
        }}
        onKeyDown={(event: KeyboardEvent<HTMLInputElement>) =>
          event.key === 'Enter' && event.currentTarget.blur()
        }
      />
    </label>
  );
}

interface Option {
  readonly value: number;
  readonly text: string;
}

function Choices({
  label,
  field,
  options,
}: {
  label: string;
  field: 'eyepiece' | 'apparent' | 'barlow' | 'air' | 'sky';
  options: readonly Option[];
}) {
  const chosen = useRig(({ rig }) => rig[field]);
  return (
    <div className="settings__field">
      <span className="settings__label">{label}</span>
      <div className="settings__places" role="group" aria-label={label}>
        {options.map(({ value, text }) => (
          <button
            key={value}
            type="button"
            aria-pressed={value === chosen}
            onClick={() => changeRig({ [field]: value })}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

const isSame = (a: Rig, b: Rig) =>
  a.tube === b.tube && a.aperture === b.aperture && a.focal === b.focal;

function specs(rig: Rig): [string, string][] {
  const optics = opticsOf(rig);
  return [
    ['Aumento', `${decimal(optics.power, 0)}×`],
    ['Se abarcan', `${decimal((optics.field * 2) / ARCSECOND / 60, 1)} minutos de arco`],
    ['Relación focal', `f/${decimal(optics.ratio, 1)}`],
    ['Aumento máximo útil', `${decimal(optics.useful, 0)}×`],
    ['Pupila de salida', `${decimal(optics.pupil, 1)} mm`],
    [
      'Detalle más fino',
      `${decimal(optics.finest, 2)}″; con este aire, ${decimal(optics.blur, 1)}″`,
    ],
    ['Estrella más débil', `magnitud ${decimal(optics.faintest, 1)}`],
    ['Luz que recoge', `${decimal(optics.light, 0)} veces la del ojo`],
  ];
}

/** La ficha del telescopio de uno, como al ir a comprarlo, y lo que sale de ella. */
export function OpticsFields() {
  const rig = useRig((state) => state.rig);
  return (
    <>
      <div className="telescope__specs">
        <label>
          Modelo
          <select
            value={MODELS.find((model) => isSame(model.rig, rig))?.name ?? ''}
            onChange={(event) => {
              const model = MODELS.find(({ name }) => name === event.target.value);
              if (!model) return;
              const { tube, aperture, focal } = model.rig;
              changeRig({ tube, aperture, focal });
            }}
          >
            <option value="" disabled>
              A medida
            </option>
            {MODELS.map(({ name }) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label>
          Tipo
          <select
            value={rig.tube}
            onChange={(event) => changeRig({ tube: event.target.value as TubeKind })}
          >
            {Object.entries(TUBES).map(([key, { name }]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <Millimeters label="Abertura (mm)" field="aperture" />
        <Millimeters label="Focal (mm)" field="focal" />
      </div>
      <p className="settings__note">{TUBES[rig.tube].about}</p>
      <Choices
        label="Ocular"
        field="eyepiece"
        options={EYEPIECES.map((value) => ({ value, text: `${value} mm` }))}
      />
      <Choices
        label="Campo aparente"
        field="apparent"
        options={APPARENTS.map((value) => ({ value, text: `${value}°` }))}
      />
      <Choices
        label="Lente de Barlow"
        field="barlow"
        options={BARLOWS.map((value) => ({ value, text: value === 1 ? 'Sin ella' : `${value}×` }))}
      />
      <Choices
        label="Aire"
        field="air"
        options={AIRS.map(({ name }, value) => ({ value, text: name }))}
      />
      <Choices
        label="Se mira desde"
        field="sky"
        options={SKIES.map(({ name }, value) => ({ value, text: name }))}
      />
      <dl className="telescope__facts">
        {specs(rig).map(([label, text]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      {adviceOf(rig).map((advice) => (
        <p key={advice} className="settings__reading">
          {advice}
        </p>
      ))}
    </>
  );
}
