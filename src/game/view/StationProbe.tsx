import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Vector3 } from 'three';
import type { Bounds } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import { placePart } from '@/editor/mounting';
import { rescaleEntity } from '@/editor/transform';
import { createEntity } from '@/entities/registry';
import { SUBSTANCES } from '@/entities/substances';
import { BENCH_SCALE, CHEMISTRY_BENCH, TOP } from '@/game/level/benches';
import type { Level, Station } from '@/game/level/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { addCopyOf } from '@/state/editorActions';
import { isZoneLit, showWeather, toggleLight } from '@/state/weatherActions';
import { MY_BLUEPRINTS, useEditorStore } from '@/state/editorStore';
import { enterBuild, isExploring, useSessionStore } from '@/state/sessionStore';
import { isKey } from '@/state/keys';
import { useWorldStore } from '@/state/worldStore';

/** Metros a los que alcanza la mano. */
const REACH = 4;
const INTERVAL = 0.1;
/** Huecos de la mesa de química donde se prueba a dejar un vaso, de delante a atrás. */
const SPOTS = 12;

/** Distancia a la que el rayo entra en la caja, o null si no la corta. */
function enters({ min, max }: Bounds, origin: Vec3, direction: Vec3): number | null {
  let [near, far] = [0, Infinity];
  for (let axis = 0; axis < 3; axis++) {
    const d = direction[axis]!;
    if (Math.abs(d) < 1e-9) {
      if (origin[axis]! < min[axis]! || origin[axis]! > max[axis]!) return null;
      continue;
    }
    const [a, b] = [(min[axis]! - origin[axis]!) / d, (max[axis]! - origin[axis]!) / d];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
    if (near > far) return null;
  }
  return near;
}

/** Deja en la mesa de química un vaso con el reactivo, en el primer hueco libre. */
function takeReagent(runtime: GameRuntime, substance: number): void {
  const beaker = rescaleEntity(
    createEntity('chemistry.beaker', { params: { substance } }),
    BENCH_SCALE,
  );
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

function operate(station: Station, runtime: GameRuntime): void {
  if (station.kind === 'storage') {
    // Al almacén se va a construir: se abre la biblioteca por las construcciones guardadas.
    enterBuild();
    useEditorStore.setState({ category: MY_BLUEPRINTS });
    return;
  }
  if (station.kind === 'light') return toggleLight(station.zone);
  if (station.kind === 'weather') return showWeather();
  if (station.kind === 'meter') return useSessionStore.setState({ meter: station.part });
  const { name, solid } = SUBSTANCES[station.substance]!;
  if (!solid) return takeReagent(runtime, station.substance);
  const notice = `Frasco de ${name.toLowerCase()}: mira un recipiente con líquido para echarle.`;
  useSessionStore.setState({ jar: station.substance, notice });
}

/** El interruptor dice lo que hará, no lo que es. */
function actionOf(station: Station): string {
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
    if (isExploring(session) && !session.aimed) {
      const { camera } = get();
      const origin = camera.position.toArray();
      const direction = camera.getWorldDirection(new Vector3()).toArray();
      // Lo que tapa la vista, como una pared, también tapa el puesto.
      const blocked = runtime.pick(origin, direction);
      const wall = blocked ? Math.hypot(...blocked.point.map((v, i) => v - origin[i]!)) : Infinity;
      let nearest = REACH;
      for (const station of level.stations) {
        const at = enters(station.bounds, origin, direction);
        if (at !== null && at < nearest && at <= wall + 0.3) [found, nearest] = [station, at];
      }
    }
    aimed.current = found;
    const action = found && actionOf(found);
    if (action !== session.stationAction) useSessionStore.setState({ stationAction: action });
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const session = useSessionStore.getState();
      if (!isKey(event, 'use') || event.repeat || !isExploring(session)) return;
      if (session.aimed || session.held || session.jar !== null) return;
      // Con un termómetro en la mano, E lo deja.
      if (!aimed.current || session.meter !== null) return;
      event.stopImmediatePropagation();
      operate(aimed.current, runtime);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [runtime]);

  return null;
}
