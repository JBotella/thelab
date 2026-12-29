import { formatRpm } from '@/core/rpm';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { commitEntities } from '@/state/editorActions';
import { useSessionStore } from '@/state/sessionStore';
import { useSimulationStore } from '@/state/simulationStore';
import { bladesOf, facingWind, turbineFlaw, windFlaw } from '@/state/windmill';
import { useWorldStore } from '@/state/worldStore';

const metres = (value: number) => value.toLocaleString('es', { maximumFractionDigits: 1 });

/** El viento y el giro de un aerogenerador en marcha. */
function TurbineRows() {
  const turbine = useSimulationStore((state) => state.turbine);
  if (!turbine) return null;
  const rows = [
    ['Viento que le llega', `${metres(turbine.wind)} m/s`],
    ['Giro de las palas', formatRpm(turbine.spin)],
  ];
  return (
    <>
      {rows.map(([label, value]) => (
        <p key={label} className="inspector__value">
          <span>{label}</span>
          <strong>{value}</strong>
        </p>
      ))}
      {turbine.stormy && (
        <div className="gears">
          <p>Hay temporal: se ha frenado para no romperse. Volverá a girar cuando amaine.</p>
        </div>
      )}
      {turbine.turning && (
        <div className="gears">
          <p>Se está volviendo hacia el viento.</p>
        </div>
      )}
    </>
  );
}

/** Si algo va a girar con el viento y, si no, por qué y cómo arreglarlo. */
export function WindStatus({ entity, editable }: { entity: EntityRecord; editable: boolean }) {
  const world = useWorldStore((state) => state.world);
  const doorOpen = useSessionStore((state) => state.doorOpen);
  const isTurbine = getPart(entity.type).turbine !== undefined;
  const blades = isTurbine ? null : bladesOf(entity, world);
  if (!isTurbine && !blades) return null;
  const flaw = blades ? windFlaw(blades, world, doorOpen) : turbineFlaw(entity, world, doorOpen);
  return (
    <>
      {isTurbine && <TurbineRows />}
      <div className="gears">
        {flaw ? (
          <div className="gears__flaw">
            <p>{flaw.text}</p>
            {blades && flaw.turns && editable && (
              <button
                type="button"
                className="tool tool--accent"
                onClick={() => commitEntities(facingWind(blades, world))}
              >
                Encarar al viento
              </button>
            )}
          </div>
        ) : (
          editable && <p>Está bien montado. Pulsa «Poner en marcha» y girará con el viento.</p>
        )}
      </div>
    </>
  );
}
