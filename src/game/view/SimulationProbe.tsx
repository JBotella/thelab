import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { resetLost, stirVessels } from '@/state/editorActions';
import { mend } from './mend';
import { addTo } from './addSolid';
import { refuel } from '@/state/refuel';
import { getSelected } from '@/state/editorStore';
import { useSessionStore } from '@/state/sessionStore';
import { useSimulationStore } from '@/state/simulationStore';
import { useWorldStore } from '@/state/worldStore';
import { isMotor } from '@/entities/registry';
import { linkedPieces } from '@/entities/connections';
import type { RopeReading } from '@/systems/mechanics/RopeSolver';

const INTERVAL = 0.1;
/** s que tarda en volver lo que se ha roto, al construir. */
const RETURNS = 3;

/** Publica para la interfaz el tiempo y el movimiento, sin volver a renderizarla cada frame. */
export function SimulationProbe({ runtime }: { runtime: GameRuntime }) {
  const wait = useRef(0);
  const missing = useRef(0);
  useFrame((_, delta) => {
    const { repairing } = useSimulationStore.getState();
    if (repairing) {
      mend(runtime, repairing);
      useSimulationStore.setState({ repairing: null });
    }
    const { refueling } = useSimulationStore.getState();
    if (refueling) {
      const entity = useWorldStore.getState().world.entities[refueling];
      if (entity) refuel(runtime, entity);
      useSimulationStore.setState({ refueling: null });
    }
    const { pouring } = useSimulationStore.getState();
    if (pouring) {
      useSimulationStore.setState({ pouring: null });
      if (!runtime.pourOver(pouring.from, pouring.to)) {
        const notice = 'No se puede verter: está vacío o lo tapa un globo.';
        useSessionStore.setState({ notice });
      }
    }
    const { adding } = useSimulationStore.getState();
    if (adding) {
      useSimulationStore.setState({ adding: null });
      addTo(runtime, adding.id, adding.substance, adding.grams);
    }
    const { clearing } = useSimulationStore.getState();
    if (clearing) {
      useSimulationStore.setState({ clearing: null });
      runtime.clearMeters(clearing);
    }
    const isBuilding = useSessionStore.getState().mode === 'build' && runtime.phase === 'stopped';
    runtime.protect(isBuilding);
    stirVessels(runtime.takeStirred());
    // Construyendo, lo que se ha roto o quemado vuelve, tras dar tiempo a verlo.
    const { lost } = runtime;
    missing.current = isBuilding && lost.length > 0 ? missing.current + delta : 0;
    if (missing.current > RETURNS) {
      missing.current = 0;
      resetLost(lost);
      runtime.restoreLost();
    }
    wait.current += delta;
    if (wait.current < INTERVAL) return;
    wait.current = 0;
    const selected = getSelected();
    const id = selected.length === 1 ? selected[0]!.id : null;
    // Se ve también con todo detenido.
    const tank = selected.length === 1 ? runtime.fuelOf(selected[0]!) : null;
    const shown = useSimulationStore.getState().fuel;
    if (tank?.litres !== shown?.litres || tank?.capacity !== shown?.capacity) {
      useSimulationStore.setState({ fuel: tank && { ...tank } });
    }
    // También sin usar: lo que se mediría en lo que trae al empezar.
    const mixture = (id && runtime.mixtureOf(selected[0]!)?.reading) || null;
    if (mixture || useSimulationStore.getState().mixture) useSimulationStore.setState({ mixture });
    const balloon = id ? runtime.liftedBy(selected[0]!) : null;
    if (balloon || useSimulationStore.getState().balloon) useSimulationStore.setState({ balloon });
    const meter = id ? runtime.meterOf(id) : null;
    const { handMeter } = runtime;
    const shownMeters = useSimulationStore.getState();
    if (meter !== shownMeters.meter || handMeter !== shownMeters.handMeter) {
      useSimulationStore.setState({ meter, handMeter });
    }
    const gauge = id ? runtime.gaugeOf(id) : null;
    if (gauge || useSimulationStore.getState().gauge) useSimulationStore.setState({ gauge });
    const furnace = id ? runtime.furnaceOf(selected[0]!) : null;
    if (furnace || useSimulationStore.getState().furnace) useSimulationStore.setState({ furnace });
    const laser = id ? runtime.laserOf(id) : null;
    if (laser || useSimulationStore.getState().laser) useSimulationStore.setState({ laser });
    const [astro, orrery] = id ? [runtime.astroOf(id), runtime.tableOf(id)] : [null, null];
    const inSpace = useSimulationStore.getState();
    if (astro || orrery || inSpace.astro || inSpace.orrery) {
      useSimulationStore.setState({ astro, orrery });
    }
    const pose = id && runtime.isActive(id) ? runtime.poseOf(id) : null;
    if (runtime.phase === 'stopped' && !pose && !useSimulationStore.getState().motion) return;
    const ropes: Record<string, RopeReading> = {};
    for (const link of id ? Object.values(useWorldStore.getState().world.connections) : []) {
      if (link.kind !== 'rope' || !linkedPieces(link).includes(id!)) continue;
      const reading = runtime.ropeReading(link);
      if (reading) ropes[link.id] = reading;
    }
    useSimulationStore.setState({
      ropes,
      elapsed: runtime.elapsed,
      broken: id !== null && (runtime.isBroken(id) || (runtime.readingOf(id)?.broken ?? false)),
      reading: id ? runtime.readingOf(id) : null,
      fluid: id ? runtime.fluidOf(id) : null,
      lift: id ? runtime.liftOf(id) : null,
      turbine: id ? (runtime.turbineOf(id)?.reading ?? null) : null,
      engine: id ? runtime.engineOf(id) : null,
      shaft: pose && isMotor(selected[0]!) ? runtime.outputSpin(selected[0]!.id) : null,
      motion: id && pose ? { position: pose.position, ...runtime.motionOf(id) } : null,
    });
  });
  return null;
}
