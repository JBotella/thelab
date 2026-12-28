import type { Vec3 } from '@/core/math';
import { endDrag, setGravity, stopPlacing, warnLooseGears } from './editorActions';
import { isStopped, useSimulationStore } from './simulationStore';
import { getPart } from '@/entities/registry';
import { lessonOf } from '@/lessons';
import { planMechanisms } from '@/systems/mechanics/mechanisms';
import { useSessionStore } from './sessionStore';
import { useWorldStore } from './worldStore';

const { getState, setState } = useSimulationStore;

/** Iniciar pone en marcha el tiempo, no las máquinas: si ninguna lo está, conviene decirlo. */
function remindMotors(): void {
  const { world } = useWorldStore.getState();
  if (lessonOf(world.id)) return;
  const driven = planMechanisms(world).filter(({ entities }) =>
    entities.some(
      ({ type }) =>
        getPart(type).drive || getPart(type).engine || getPart(type).rocket || getPart(type).orrery,
    ),
  );
  if (driven.length === 0 || driven.some(({ live }) => live)) return;
  useSessionStore.setState({
    notice: 'Los motores están apagados: enciende cada uno con «Poner en marcha», o con E a pie.',
  });
}

export function play(): void {
  if (isStopped()) {
    // Cierra lo que hubiera a medias: durante la simulación no se edita.
    endDrag();
    stopPlacing();
    warnLooseGears(Object.values(useWorldStore.getState().world.entities));
    setState({ elapsed: 0 });
    remindMotors();
  }
  setState({ phase: 'running' });
}

export function togglePlay(): void {
  if (getState().phase === 'running') setState({ phase: 'paused' });
  else play();
}

export const stop = () => setState({ phase: 'stopped', elapsed: 0, motion: null });

/** Vuelve al principio y sigue como estuviera: en marcha o en pausa. */
export function reset(): void {
  if (!isStopped()) setState(({ run }) => ({ run: run + 1, elapsed: 0 }));
}

export const GRAVITIES = [
  { name: 'Tierra', value: 9.81 },
  { name: 'Luna', value: 1.62 },
  { name: 'Marte', value: 3.72 },
  { name: 'Júpiter', value: 24.79 },
  { name: 'Sin gravedad', value: 0 },
] as const;

export const chooseGravity = (value: number) => setGravity([0, -value, 0] satisfies Vec3);
