import {
  LIGHT_ZONES,
  lightZones,
  isLightOn,
  RULE_LIMITS,
  rulesOf,
  WEATHERS,
  type SimulationRules,
} from '@/entities/simulation';
import { weatherOf } from '@/entities/weather';
import { setRules } from '@/state/editorActions';
import { setLight, setYardAutomatic } from '@/state/weatherActions';
import { useWorldStore } from '@/state/worldStore';
import { Slider } from './Slider';

/** Las reglas de `preset` son las que hay ahora; las que no menciona dan igual. */
export const matches = (rules: SimulationRules, preset: Partial<SimulationRules>): boolean =>
  (Object.keys(preset) as (keyof SimulationRules)[]).every(
    (key) => JSON.stringify(preset[key]) === JSON.stringify(rules[key]),
  );

const number = (value: number, digits = 0) =>
  value.toLocaleString('es', { maximumFractionDigits: digits });
const clock = (hour: number) =>
  `${Math.floor(hour) % 24}:${String(Math.round((hour % 1) * 60)).padStart(2, '0')}`;
const percent = (value: number) => `${Math.round(value * 100)} %`;

/** El tiempo que hace fuera y las luces de cada zona. Se guardan con el laboratorio. */
export function WeatherSettings() {
  const rules = rulesOf(useWorldStore((state) => state.world.simulation));
  const weather = weatherOf(rules);
  const { direct, diffuse, toSun, dark, rain, clouds } = weather;
  // Lo que recibiría una placa tumbada en el patio.
  const flat = direct * Math.max(0, toSun[1]) + diffuse;
  return (
    <>
      <div className="settings__places" role="group" aria-label="Tiempo">
        {WEATHERS.map(({ name, rules: preset }) => (
          <button
            key={name}
            type="button"
            aria-pressed={matches(rules, preset)}
            onClick={() => setRules(preset)}
          >
            {name}
          </button>
        ))}
      </div>
      <p className="settings__reading">
        Una placa tumbada en el patio recibe ahora <strong>{number(flat)} W/m²</strong>
      </p>
      <Slider
        label="Hora"
        value={rules.hour}
        min={RULE_LIMITS.hour[0]}
        max={RULE_LIMITS.hour[1]}
        step={0.25}
        format={clock}
        onCommit={(hour) => setRules({ hour })}
        hint="Mueve el sol: cuanto más bajo, menos luz llega y más largas son las sombras."
      />
      <Slider
        label="Nubes"
        value={clouds}
        min={RULE_LIMITS.clouds[0]}
        max={RULE_LIMITS.clouds[1]}
        step={0.05}
        format={percent}
        onCommit={(cover) => setRules({ clouds: cover })}
        hint={
          rules.air === 0
            ? 'Sin aire no hay nubes ni lluvia.'
            : 'Con el cielo cubierto llega la cuarta parte de la luz, y sin sombras.'
        }
      />
      <Slider
        label="Lluvia"
        value={rain}
        min={RULE_LIMITS.rain[0]}
        max={RULE_LIMITS.rain[1]}
        step={1}
        format={(value) => (value ? `${number(value)} mm/h` : 'No llueve')}
        onCommit={(next) => setRules({ rain: next })}
        hint="Trae nubes. Con 2 es llovizna; con 30, un aguacero."
      />
      <Slider
        label="Viento"
        value={rules.wind}
        min={RULE_LIMITS.wind[0]}
        max={RULE_LIMITS.wind[1]}
        step={0.5}
        format={(value) => (value ? `${number(value, 1)} m/s` : 'En calma')}
        onCommit={(wind) => setRules({ wind })}
        hint="Sopla en el patio. En la nave solo entra por la persiana abierta. Con 5 es una brisa; con 20, un temporal."
      />
      <Slider
        label="Cambios del viento"
        value={rules.gusts}
        min={RULE_LIMITS.gusts[0]}
        max={RULE_LIMITS.gusts[1]}
        step={0.05}
        format={(value) => (value ? percent(value) : 'Sopla siempre igual')}
        onCommit={(gusts) => setRules({ gusts })}
        hint="Viene a rachas y gira hacia los lados. De media sopla lo que dice el mando de arriba."
      />
      <Slider
        label="Sol a mediodía"
        value={rules.sun}
        min={RULE_LIMITS.sun[0]}
        max={RULE_LIMITS.sun[1]}
        step={10}
        format={(value) => `${number(value)} W/m²`}
        onCommit={(sun) => setRules({ sun })}
        hint="El que llegaría alto y sin nubes: 1000 en la Tierra."
      />
      <h3 className="settings__group">Luces</h3>
      <div className="settings__lights">
        {lightZones.map((zone) => {
          const on = isLightOn(rules.lights, zone, dark);
          const automatic = zone === 'yard' && rules.lights.yard === undefined;
          return (
            <button key={zone} type="button" aria-pressed={on} onClick={() => setLight(zone, !on)}>
              {LIGHT_ZONES[zone]}
              <span>
                {on ? 'Encendida' : zone === 'yard' || zone === 'dome' ? 'Apagada' : 'Emergencia'}
                {automatic && ', automática'}
              </span>
            </button>
          );
        })}
      </div>
      {rules.lights.yard !== undefined && (
        <button type="button" className="settings__reset" onClick={setYardAutomatic}>
          Farolas automáticas
        </button>
      )}
      <p className="settings__note">
        También hay un interruptor junto a cada puerta. Con una zona apagada quedan las luces de
        emergencia.
      </p>
    </>
  );
}
