import { useEffect, useState } from 'react';
import { lessonOf } from '@/lessons';
import type { Level } from '@/game/level/types';
import { rulesNow, useDaylight } from '@/state/daylight';
import { setCarFinder } from '@/state/parking';
import { setRoom } from '@/state/solidRoom';
import { changeSettings, useSettingsStore } from '@/state/settingsStore';
import { useSessionStore } from '@/state/sessionStore';
import { useSimulationStore } from '@/state/simulationStore';
import { useWorldStore } from '@/state/worldStore';
import { GameRuntime } from '@/game/runtime/GameRuntime';

/** Ata la vida del runtime (memoria WASM) a la del componente y lo mantiene al día. */
export function useGameRuntime(level: Level): GameRuntime | null {
  const [runtime, setRuntime] = useState<GameRuntime | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let cancelled = false;
    let cleanup = () => {};
    GameRuntime.create(level, useWorldStore.getState().world).then((created) => {
      if (cancelled) return created.dispose();
      created.rigs.plaza.mass = useSettingsStore.getState().bodyMass;
      created.rigs.plaza.onMass = (bodyMass) => changeSettings({ bodyMass });
      // Una lección cuenta con que su montaje eche a andar al iniciar.
      const setStart = ({ id }: { id: string }) => {
        created.autoStart = lessonOf(id) !== undefined;
      };
      const setMoment = () => {
        const { hour, date } = rulesNow();
        created.moment = { hour, date };
      };
      const unsubscribeDay = useDaylight.subscribe(setMoment);
      const unsubscribe = useWorldStore.subscribe(({ world }, previous) => {
        setStart(world);
        created.sync(world);
        setMoment();
        // Se ha abierto otro laboratorio.
        if (world.id !== previous.world.id) created.player.respawn();
      });
      const unsubscribeSimulation = useSimulationStore.subscribe(
        ({ phase, run, pressed }, previous) => {
          created.setPhase(phase);
          created.press(pressed);
          if (run !== previous.run) created.restart();
        },
      );
      const unsubscribeSession = useSessionStore.subscribe(
        ({ doorOpen, gateOpen, returns, destination, taken }, previous) => {
          if (taken !== previous.taken) created.stow(taken);
          if (doorOpen !== previous.doorOpen) created.door.setOpen(doorOpen);
          if (gateOpen !== previous.gateOpen) created.gate.setOpen(gateOpen);
          if (returns !== previous.returns) created.returnToStart(destination?.position);
        },
      );
      setRoom((pieces) => created.pushOut(pieces));
      setCarFinder((id) => created.carPiecesOf(id));
      cleanup = () => {
        setCarFinder(null);
        setRoom(null);
        unsubscribeSession();
        unsubscribe();
        unsubscribeDay();
        unsubscribeSimulation();
        created.dispose();
      };
      // Cubre los cambios ocurridos mientras cargaba el WASM.
      setStart(useWorldStore.getState().world);
      created.sync(useWorldStore.getState().world);
      setMoment();
      created.setPhase(useSimulationStore.getState().phase);
      created.door.setOpen(useSessionStore.getState().doorOpen);
      created.gate.setOpen(useSessionStore.getState().gateOpen);
      setRuntime(created);
    }, setError);
    return () => {
      cancelled = true;
      setRuntime(null);
      cleanup();
    };
  }, [level]);

  // Relanzado durante el render para que lo recoja el ErrorBoundary.
  if (error) throw error;
  return runtime;
}
