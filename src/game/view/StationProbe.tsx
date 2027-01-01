import {
  armCatapult,
  CATAPULT_KNOBS,
  fireCatapult,
  rideCatapult,
  tuneCatapult,
} from '@/state/catapult';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type { Vec3 } from '@/core/math';
import { placePart } from '@/editor/mounting';
import { rescaleEntity } from '@/editor/transform';
import { createEntity } from '@/entities/registry';
import { SUBSTANCES } from '@/entities/substances';
import { benchScaleOf } from '@/entities/benchScale';
import { CHEMISTRY_BENCH, TOP } from '@/game/level/benches';
import { stationAt } from '@/game/level/stations';
import type { Level, Station } from '@/game/level/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { showSystem } from '@/state/astronomy';
import { showExperiment } from '@/state/experiments';
import { addCopyOf } from '@/state/editorActions';
import { isZoneLit, showControls, toggleLight } from '@/state/weatherActions';
import { MY_BLUEPRINTS, useEditorStore } from '@/state/editorStore';
import { enterBuild, isExploring, openTuner, useSessionStore } from '@/state/sessionStore';
import { sightOf } from './thirdPerson';
import { dropTool, hasTool, takeExtinguisher, takeGun, takeMeter, takeTorch } from './handTools';
import type { EntityId } from '@/entities/types';
import { isKey } from '@/state/keys';
import { goNow, toggleFigures, toggleNight, usePlanetarium } from '@/state/planetariumStore';
import { RAILS } from '@/entities/mechanics/sled';
import {
  bringCar,
  changeCrashSpeed,
  changeNose,
  changeProtection,
  launchCrash,
  useCrash,
} from '@/state/crash';
import { changeRockets, collectSled, launchSled, swapEngines } from '@/state/sled';
import { changeTunnelSpeed, nextModel, tiltModel, toggleSmoke, toggleTunnel } from '@/state/tunnel';
import { nextShield, nextSource, toggleMagnet } from '@/state/cloud';
import { changeCannonEnergy, fireCannons, nextCannon, nextTargets } from '@/state/cannons';
import { changeCoilPower, moveRod, toggleCoil } from '@/state/tesla';
import { pressRig } from '@/state/rigs';
import { nextPiece, pressDown, pressMine, raisePress, takeMine } from '@/state/press';
import { callLift, dropTower, nextCargo, togglePump } from '@/state/tower';
import { openTelescope } from '@/state/telescopeStore';
import { useWorldStore } from '@/state/worldStore';

const INTERVAL = 0.1;
/** Huecos de la mesa de química donde se prueba a dejar un vaso, de delante a atrás. */
const SPOTS = 12;

/** Deja en la mesa de química un vaso con el reactivo, en el primer hueco libre. */
function takeReagent(runtime: GameRuntime, substance: number): void {
  const normal = createEntity('chemistry.beaker', { params: { substance } });
  const beaker = rescaleEntity(normal, benchScaleOf([normal]));
  const entities = Object.values(useWorldStore.getState().world.entities);
  const { x, z, length } = CHEMISTRY_BENCH;
  for (let i = 0; i < SPOTS; i++) {
    const along = x - length / 2 + 0.4 + (i * (length - 0.8)) / (SPOTS - 1);
    for (const across of [0.4, 0.15]) {
      const hit = {
        target: null,
        point: [along, TOP, z + across] as Vec3,
        normal: [0, 1, 0] as Vec3,
      };
      const { entity } = placePart(beaker, hit, { yaw: 0, grid: null }, entities);
      if (runtime.overlapOf([entity], [])) continue;
      addCopyOf({ entities: [entity], connections: [], controls: {}, programs: {} });
      const name = SUBSTANCES[substance]!.name.toLowerCase();
      useSessionStore.setState({ notice: `Un vaso de ${name} en la mesa de química.` });
      return;
    }
  }
  useSessionStore.setState({ notice: 'No queda sitio en la mesa de química: retira algo antes.' });
}

const PLANETARIUM = {
  panel: () => showControls('planetarium', 'city'),
  now: goNow,
  pace: toggleNight,
  figures: toggleFigures,
} as const;

function operate(station: Station, runtime: GameRuntime): void {
  if (station.kind === 'storage') {
    // Al almacén se va a construir: se abre la biblioteca por las construcciones guardadas.
    enterBuild();
    useEditorStore.setState({ category: MY_BLUEPRINTS });
    return;
  }
  if (station.kind === 'light') return toggleLight(station.zone);
  if (station.kind === 'weather') return showControls('weather');
  if (station.kind === 'meter') return takeMeter(station.part, station.tool);
  if (station.kind === 'orrery') return showSystem(station.system);
  if (station.kind === 'experiment')
    return showExperiment(runtime, station.table, station.experiment);
  if (station.kind === 'planetarium') return PLANETARIUM[station.command]();
  if (station.kind === 'domeDoor') {
    const door = runtime.domeDoor;
    return door.setOpen(!door.isOpen);
  }
  if (station.kind === 'sled') {
    const rail = RAILS[station.rail]!;
    if (station.command === 'launch') return launchSled(runtime, rail);
    if (station.command === 'collect') return collectSled(runtime, rail);
    if (station.command === 'swap') return swapEngines(runtime, rail);
    return changeRockets(runtime, rail, station.command === 'more' ? 1 : -1);
  }
  if (station.kind === 'crash') {
    if (station.command === 'launch') return launchCrash(runtime);
    if (station.command === 'car') return bringCar(runtime);
    if (station.command === 'belt' || station.command === 'airbag' || station.command === 'helmet')
      return changeProtection(runtime, station.command);
    if (station.command === 'nose') return changeNose(runtime);
    return changeCrashSpeed(station.command === 'faster' ? 1 : -1);
  }
  if (station.kind === 'catapult') {
    const { command } = station;
    if (command === 'settings') return openTuner('catapult');
    if (command === 'ride') return rideCatapult(runtime);
    if (command === 'fire') return fireCatapult(runtime);
    if (command === 'arm') return runtime.catapult.isBusy ? undefined : armCatapult(runtime);
    if (command === 'cargo') return tuneCatapult(runtime, 'cargo', 1);
    const [kind, way] = CATAPULT_KNOBS[command];
    return tuneCatapult(runtime, kind, way);
  }
  if (station.kind === 'cloud') {
    if (station.command === 'source') return nextSource(runtime);
    return station.command === 'shield' ? nextShield(runtime) : toggleMagnet(runtime);
  }
  if (station.kind === 'cannon') {
    const { command } = station;
    if (command === 'settings') return openTuner('cannons');
    if (command === 'fire') return fireCannons(runtime);
    if (command === 'which') return nextCannon(runtime);
    if (command === 'targets') return nextTargets(runtime);
    return changeCannonEnergy(runtime, command === 'more' ? 1 : -1);
  }
  if (station.kind === 'tesla') {
    const { command } = station;
    if (command === 'settings') return openTuner('tesla');
    if (command === 'power') return toggleCoil(runtime);
    if (command === 'rod') return moveRod(runtime);
    return changeCoilPower(runtime, command === 'more' ? 1 : -1);
  }
  if (station.kind === 'rig') return pressRig(runtime, station.rig, station.command);
  if (station.kind === 'press') {
    if (station.command === 'settings') return openTuner('press');
    if (station.command === 'press') return pressDown(runtime);
    if (station.command === 'mine') return pressMine(runtime);
    if (station.command === 'out') return takeMine(runtime);
    return station.command === 'raise' ? raisePress(runtime) : nextPiece(runtime);
  }
  if (station.kind === 'tower') {
    const { command } = station;
    if (command === 'drop') return dropTower(runtime);
    if (command === 'cargo') return nextCargo(runtime);
    if (command === 'pump') return togglePump(runtime);
    return callLift(runtime, command);
  }
  if (station.kind === 'tunnel') {
    const poseOf = (id: EntityId) => runtime.poseOf(id);
    if (station.command === 'settings') return openTuner('tunnel');
    if (station.command === 'power') return toggleTunnel();
    if (station.command === 'smoke') return toggleSmoke();
    if (station.command === 'model') return nextModel(poseOf);
    if (station.command === 'up' || station.command === 'down')
      return tiltModel(poseOf, station.command === 'up' ? 1 : -1);
    return changeTunnelSpeed(station.command === 'faster' ? 1 : -1);
  }
  if (station.kind === 'telescope') return openTelescope();
  if (station.kind === 'torch') return takeTorch();
  if (station.kind === 'gun') return useSessionStore.getState().gun ? dropTool() : takeGun();
  if (station.kind === 'extinguisher')
    return takeExtinguisher({ agent: station.agent }, station.tool!);
  const { name, solid } = SUBSTANCES[station.substance]!;
  if (!solid) return takeReagent(runtime, station.substance);
  const notice = `Frasco de ${name.toLowerCase()}: mira un recipiente con líquido para echarle.`;
  useSessionStore.setState({ jar: station.substance, notice });
}

/** El interruptor dice lo que hará, no lo que es. */
function actionOf(station: Station): string {
  if (station.kind === 'planetarium') {
    const { pace, figures, live } = usePlanetarium.getState();
    if (station.command === 'pace' && pace > 0) return 'Parar el cielo';
    if (station.command === 'now' && live) return 'Ya se ve el cielo de ahora mismo';
    if (station.command === 'figures') return `${figures ? 'Quitar' : 'Poner'} las constelaciones`;
  }
  if (station.kind === 'crash' && station.command === 'launch')
    return `Chocar a ${useCrash.getState().speed} km/h`;
  if (station.kind === 'domeDoor') return `Abrir o cerrar ${station.action}`;
  if (station.kind !== 'light') return station.action;
  return `${isZoneLit(station.zone) ? 'Apagar' : 'Encender'} ${station.action}`;
}

/** A pie: los puestos del escenario que se usan con E, como el almacén o los frascos de química. */
export function StationProbe({ level, runtime }: { level: Level; runtime: GameRuntime }) {
  const get = useThree((state) => state.get);
  const wait = useRef(0);
  const aimed = useRef<Station | null>(null);

  useFrame((_, delta) => {
    wait.current += delta;
    if (wait.current < INTERVAL) return;
    wait.current = 0;
    const session = useSessionStore.getState();
    let found: Station | null = null;
    if (isExploring(session) && !session.aimed && !session.drone) {
      const { origin, direction } = sightOf(get().camera);
      // Lo que tapa la vista, como una pared, también tapa el puesto.
      const blocked = runtime.pick(origin, direction);
      const wall = blocked ? Math.hypot(...blocked.point.map((v, i) => v - origin[i]!)) : Infinity;
      found = stationAt(level.stations, origin, direction, wall);
    }
    aimed.current = found;
    const action = found && actionOf(found);
    if (action !== session.stationAction) useSessionStore.setState({ stationAction: action });
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const session = useSessionStore.getState();
      if (!isKey(event, 'use') || event.repeat || !isExploring(session)) return;
      if (session.drone || session.aimed || session.held || session.jar !== null) return;
      // Con una herramienta en la mano, E la deja.
      if (!aimed.current || hasTool()) return;
      event.stopImmediatePropagation();
      // Si abre un buscador, que no empiece con esta letra escrita.
      event.preventDefault();
      operate(aimed.current, runtime);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [runtime]);

  return null;
}
