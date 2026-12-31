import { useState } from 'react';
import { formatRpm } from '@/core/rpm';
import { getEntityMass } from '@/entities/mass';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { buildableMaterials, type MaterialId } from '@/materials/catalog';
import { saveSelection } from '@/state/blueprintStore';
import {
  commitEntities,
  deleteSelection,
  duplicateSelection,
  toggleAnchored,
  startPouring,
  toggleRunning,
} from '@/state/editorActions';
import { initialLiquidMass } from '@/systems/mechanics/liquid';
import { useWorldStore } from '@/state/worldStore';
import { canRun, isGlass, mechanismOf, runVerb } from '@/systems/mechanics/mechanisms';
import { useSelected, useSelectionRunning } from '@/state/editorStore';
import { editSketch, isDrawn, makeMould } from '@/state/sketch';
import { useKeyNames } from '@/state/keys';
import { toggleGuide, useSessionStore } from '@/state/sessionStore';
import { useSimulationStore } from '@/state/simulationStore';
import {
  BalloonFields,
  FurnaceFields,
  GaugeFields,
  LaserFields,
  MeterFields,
  MouldFields,
  SolidFields,
} from './ExperimentFields';
import { AmmoFields } from './AmmoFields';
import { AstroFields } from './AstroFields';
import { ConnectionList } from './ConnectionList';
import {
  ControlField,
  EngineFields,
  FuelFields,
  FluidReading,
  LiveReading,
  RepairButton,
  SupplyRating,
  MixtureFields,
} from './ElectricFields';
import { EntityFields } from './EntityFields';
import { RecordFields } from './RecordFields';
import { GearStatus } from './GearStatus';
import { Icon } from './icons';
import { ProgramEditor } from './ProgramEditor';
import { WindStatus } from './WindStatus';

const formatMass = (kg: number) =>
  kg >= 1000
    ? `${(kg / 1000).toLocaleString('es', { maximumFractionDigits: 2 })} t`
    : `${kg.toLocaleString('es', { maximumSignificantDigits: 3 })} kg`;

function NameField({ entity }: { entity: EntityRecord }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    const name = draft?.trim();
    setDraft(null);
    if (name && name !== entity.name) commitEntities([{ ...entity, name }]);
  };
  return (
    <input
      className="inspector__name"
      aria-label="Nombre"
      maxLength={60}
      value={draft ?? entity.name}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
    />
  );
}

function LiveMotion() {
  const motion = useSimulationStore((state) => state.motion);
  const lift = useSimulationStore((state) => state.lift);
  const shaft = useSimulationStore((state) => state.shaft);
  if (!motion) return null;
  const { speed, spin, position } = motion;
  const format = (value: number, digits = 2) =>
    value.toLocaleString('es', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const rows = [
    ['Velocidad', `${format(speed)} m/s`],
    // La carcasa de un motor está quieta: lo que interesa es su eje.
    shaft === null ? ['Giro', formatRpm(spin)] : ['Gira ahora a', formatRpm(shaft)],
    ...(lift === null ? [] : [['Empuje del agua', `${format(lift, lift < 10 ? 1 : 0)} N`]]),
    ...(['X', 'Y', 'Z'] as const).map((axis, i) => [
      `Posición ${axis}`,
      `${format(position[i as 0])} m`,
    ]),
  ];
  return rows.map(([label, value]) => (
    <p key={label} className="inspector__value">
      <span>{label}</span>
      <strong>{value}</strong>
    </p>
  ));
}

/** kg de líquido de lo seleccionado: el que hay ahora, o el de empezar. */
function useLiquidMass(selected: readonly EntityRecord[]): number {
  const live = useSimulationStore(({ fluid, mixture }) =>
    fluid?.volume !== undefined ? fluid.volume * 1000 : mixture?.volume,
  );
  if (selected.length === 1 && live !== undefined) return live;
  return selected.reduce((sum, entity) => sum + initialLiquidMass(entity), 0);
}

export function Inspector() {
  const stopped = useSimulationStore((state) => state.phase === 'stopped');
  const running = useSelectionRunning();
  const guideOpen = useSessionStore((state) => state.guideOpen);
  const selected = useSelected();
  const liquid = useLiquidMass(selected);
  const keyOf = useKeyNames();
  const world = useWorldStore((state) => state.world);
  const [first] = selected;
  if (!first) return null;

  // Lo que está en movimiento no está donde se construyó: primero hay que pararlo.
  const editable = stopped && !running;
  const single = selected.length === 1;
  const sameMaterial = selected.every((entity) => entity.materialId === first.materialId);
  const mass = selected.reduce((sum, entity) => sum + getEntityMass(entity), 0);
  const anchored = selected.every((entity) => entity.anchored);
  const { electrical } = getPart(first.type);
  const mechanism = mechanismOf(first.id, world);
  const runs = mechanism !== undefined && canRun(mechanism);
  const programmable = electrical?.(first.params).model.kind === 'controller';
  const setMaterial = (materialId: MaterialId) =>
    commitEntities(selected.map((entity) => ({ ...entity, materialId })));

  return (
    <aside className="panel inspector" aria-label="Propiedades">
      {single && editable ? (
        <NameField key={`name-${first.id}`} entity={first} />
      ) : (
        <h2 className="inspector__name">{single ? first.name : `${selected.length} piezas`}</h2>
      )}
      {single && (
        <button
          type="button"
          className="tool inspector__guide"
          aria-pressed={guideOpen}
          title={`Ficha del componente (${keyOf('guide')})`}
          onClick={toggleGuide}
        >
          <Icon name="guide" />
          Qué es y cómo se usa
        </button>
      )}
      {runs && (
        <button
          type="button"
          className={`tool inspector__power ${running ? 'tool--accent' : ''}`}
          aria-pressed={running}
          title={`Funciona aunque no se inicie la simulación, y sigue así al volver a abrir el laboratorio. Al pararlo, lo que gira se frena solo. A pie, con la tecla ${keyOf('use')}.`}
          onClick={() => toggleRunning(first.id)}
        >
          <Icon name="power" />
          {runVerb(mechanism)}
        </button>
      )}
      {single && isGlass(first) && (
        <button
          type="button"
          className="tool inspector__power"
          disabled={!stopped}
          title="Lo vuelca en otro recipiente, que se elige con un clic"
          onClick={startPouring}
        >
          <Icon name="chemistry.beaker" />
          Verter en…
        </button>
      )}
      {!runs && running && (
        <button
          type="button"
          className="tool inspector__power"
          title="Vuelve a su sitio y a lo que contenía al empezar. Hace falta para moverlo o cambiarlo."
          onClick={() => toggleRunning(first.id)}
        >
          <Icon name="power" />
          Dejar como al principio
        </button>
      )}
      {single && <WindStatus entity={first} editable={editable} />}
      {single && <ControlField key={`control-${first.id}`} entity={first} />}
      {single && <SupplyRating entity={first} />}
      {single && !editable && <RepairButton entity={first} />}
      {single && !editable && <LiveReading entity={first} />}
      {single && !editable && <FluidReading />}
      {single && <AstroFields entity={first} editable={editable} />}
      {single && <RecordFields entity={first} />}
      {single && <FuelFields entity={first} />}
      {single && !editable && <EngineFields entity={first} />}
      {single && <MixtureFields />}
      {single && isGlass(first) && <SolidFields key={`solid-${first.id}`} entity={first} />}
      {single && <BalloonFields />}
      {single && <LaserFields />}
      {single && <FurnaceFields />}
      {single && <GaugeFields isElectric={getPart(first.type).electrical !== undefined} />}
      {single && <MeterFields entity={first} />}
      {single && first.type === 'ballistics.gun' && (
        <AmmoFields key={`ammo-${first.id}`} entity={first} />
      )}
      {single && programmable && <ProgramEditor key={`program-${first.id}`} entity={first} />}
      {!getPart(first.type).celestial && (
        <label className="field field--wide">
          <span>Material</span>
          <select
            disabled={!editable}
            value={sameMaterial ? first.materialId : ''}
            onChange={(event) => setMaterial(event.target.value as MaterialId)}
          >
            {!sameMaterial && (
              <option value="" disabled>
                Varios
              </option>
            )}
            {buildableMaterials.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="inspector__value">
        <span>{getPart(first.type).celestial ? 'Peso de la maqueta' : 'Masa'}</span>
        <strong>{formatMass(mass)}</strong>
      </p>
      {liquid > 0 && (
        <p className="inspector__value">
          <span>Líquido</span>
          <strong>+ {formatMass(liquid)}</strong>
        </p>
      )}
      <label className="inspector__check">
        <input type="checkbox" disabled={!editable} checked={anchored} onChange={toggleAnchored} />
        Fija: no se mueve al simular
      </label>
      {!editable && (
        <p className="inspector__hint">
          {stopped
            ? 'En marcha no se puede mover ni cambiar: páralo antes. Quitar una unión también lo para.'
            : 'Mientras se simula no se puede cambiar: pulsa «Detener».'}
        </p>
      )}
      {single && stopped && <ConnectionList entity={first} running={running} />}
      {!editable && !getPart(first.type).celestial && <LiveMotion />}
      {editable && single && (
        <>
          {isDrawn(first) && (
            <button
              type="button"
              className="tool inspector__power"
              onClick={() => editSketch(first)}
            >
              <Icon name="custom.profile" />
              Cambiar el dibujo
            </button>
          )}
          {first.type === 'custom.profile' && (
            <button
              type="button"
              className="tool inspector__power"
              title="Un molde con este contorno, para fabricarla en metal con el crisol"
              onClick={() => makeMould(first)}
            >
              <Icon name="chemistry.mould" />
              Hacer su molde
            </button>
          )}
          <MouldFields entity={first} />
          <GearStatus entity={first} />
          <EntityFields key={`fields-${first.id}`} entity={first} />
        </>
      )}
      {editable && (
        <div className="inspector__actions">
          <button
            type="button"
            className="tool inspector__save"
            title="Con sus medidas, sus uniones y sus programas, para usarla en cualquier laboratorio"
            onClick={saveSelection}
          >
            <Icon name="blueprints" />
            Guardar construcción
          </button>
          <button
            type="button"
            className="tool"
            title="Duplicar (Ctrl+D)"
            onClick={duplicateSelection}
          >
            <Icon name="duplicate" />
            Duplicar
          </button>
          <button type="button" className="tool" title="Eliminar (Supr)" onClick={deleteSelection}>
            <Icon name="delete" />
            Eliminar
          </button>
        </div>
      )}
    </aside>
  );
}
