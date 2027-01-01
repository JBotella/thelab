import { useFrame, useThree } from '@react-three/fiber';
import { zoomAfter } from '@/game/input/zoom';
import { useCallback, useEffect, useRef } from 'react';
import { Vector3, type Camera } from 'three';
import { clamp, distance, rotationBetween } from '@/core/math';
import { formatRpm } from '@/core/rpm';
import type { SurfaceHit } from '@/editor/placement';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { isTub, openTub } from '@/state/tub';
import { tongsTip } from './tongs';
import { cavityOf, interiorOf } from '@/entities/interior';
import { getPart, isMotor, supplyOf } from '@/entities/registry';
import { nextDose } from '@/state/dose';
import { addTo } from './addSolid';
import type { EntityId, EntityRecord } from '@/entities/types';
import {
  beginControl,
  endControl,
  flipSwitch,
  keepCast,
  isSwitch,
  pressButton,
  releaseButton,
  setControl,
  stirVessels,
  toggleRunning,
  swapNext,
} from '@/state/editorActions';
import { changeAmmo } from '@/state/handGun';
import { dropTool, takeExtinguisher, takeMeter } from './handTools';
import { mend } from './mend';
import { describePhase, formatDistance, formatPeriod } from '@/state/astronomy';
import { DAY } from '@/systems/astronomy/Orbits';
import { refuel, wantsFuel } from '@/state/refuel';
import {
  DOOR,
  GATE,
  isExploring,
  toggleDoor,
  toggleGate,
  useSessionStore,
} from '@/state/sessionStore';
import { isKey } from '@/state/keys';
import { changeSettings, useSettingsStore } from '@/state/settingsStore';
import { changeDistance, isThirdPerson, sightOf } from './thirdPerson';
import { bringBack, collectSled, endChase } from '@/state/sled';
import { useWorldStore } from '@/state/worldStore';
import { extinguisherOf } from '@/systems/thermal/extinguisher';
import { controlOf } from '@/systems/electricity/terminals';
import type { MixtureReading } from '@/systems/chemistry/Mixture';
import { describeStroke } from '@/systems/engines/strokes';
import { canRun, mechanismOf } from '@/systems/mechanics/mechanisms';

const INTERVAL = 0.1;
/** Metros a los que alcanza la mano del jugador. */
const REACH = 4;
/** Milisegundos sin mover la rueda para dar por terminado un ajuste: se deshace de una vez. */
const WHEEL_PAUSE = 400;

function aimedControl(id: EntityId) {
  const { world } = useWorldStore.getState();
  const entity = world.entities[id];
  if (!entity) return undefined;
  const { control, orrery } = getPart(entity.type);
  return control && { control, value: controlOf(world, entity), isOrrery: Boolean(orrery) };
}

/** Lo que se ha fundido de una pieza. */
export function describeMelt({ melted, cast }: { melted: number; cast: boolean }): string {
  if (melted >= 1) return 'fundido';
  if (melted <= 0) return 'ya sólido';
  const share = Math.round(melted * 100);
  return cast ? `solidificándose, queda un ${share} % líquido` : `fundido al ${share} %`;
}

/** Cómo va lo que se ha vertido en un molde. */
export function describeMould(mould: NonNullable<ReturnType<GameRuntime['mouldOf']>>): string {
  const { metal, filled, solid, ready } = mould;
  const state = ready ? 'listo para sacar' : solid ? 'ya sólido, no se ha llenado' : 'líquido';
  return `${metal.toLowerCase()}, lleno al ${Math.round(Math.min(1, filled) * 100)} %, ${state}`;
}

/** Cuánto hay en un recipiente, y cómo está. */
function describeMixture(name: string, { volume, ph, temperature }: MixtureReading): string {
  if (volume <= 0) return `${name}: vacío`;
  const shown = (value: number, digits: number) =>
    value.toLocaleString('es', { maximumFractionDigits: digits });
  // Siempre con un decimal: se enfría despacio, y así se ve que baja.
  const celsius = temperature.toLocaleString('es', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const amount = volume < 1 ? `${shown(volume * 1000, 0)} mL` : `${shown(volume, 2)} L`;
  return `${name}: ${amount}, pH ${shown(ph, 1)}, ${celsius} °C`;
}

/** Lo arranca si hace falta y se sube. */
function climbIn(runtime: GameRuntime, id: EntityId): void {
  if (!mechanismOf(id, useWorldStore.getState().world)?.live) toggleRunning(id);
  if (runtime.board(id)) return;
  const notice = 'Está fijado a su sitio: suéltalo en el inspector para conducirlo.';
  useSessionStore.setState({ notice });
}

/** Las piezas con las que se pilota desde una: el dron del que forma parte o, con un mando, todos. */
function dronesFrom(id: EntityId): EntityRecord[] {
  const { world } = useWorldStore.getState();
  const own = getPart(world.entities[id]!.type).remote
    ? Object.values(world.entities)
    : (mechanismOf(id, world)?.entities ?? []);
  return own.filter(({ type }) => getPart(type).autopilot);
}

/** Coge los mandos del dron más cercano. Lo pone en marcha si hace falta. */
function takeControls(runtime: GameRuntime, id: EntityId): void {
  const eye = runtime.eye;
  const away = (piece: EntityRecord) =>
    distance(eye, (runtime.poseOf(piece.id) ?? piece.transform).position);
  const [drone] = dronesFrom(id).sort((a, b) => away(a) - away(b));
  if (!drone) {
    const notice = 'No hay ningún dron: hay modelos montados en «Mis construcciones».';
    return useSessionStore.setState({ notice });
  }
  if (!mechanismOf(drone.id, useWorldStore.getState().world)?.live) toggleRunning(drone.id);
  if (runtime.takeRemote(drone.id)) return useSessionStore.setState({ onboard: false, zoom: 1 });
  const notice = 'Está fijado a su sitio: suéltalo en el inspector para volarlo.';
  useSessionStore.setState({ notice });
}

/** Donde se lleva lo que se tiene en la mano: abajo a la derecha, y de pie. */
function moveHand(runtime: GameRuntime, camera: Camera): void {
  const ahead = camera.getWorldDirection(new Vector3());
  const right = new Vector3().crossVectors(ahead, camera.up).normalize();
  const at = camera.position.clone().addScaledVector(ahead, 0.6).addScaledVector(right, 0.24);
  at.y -= 0.2;
  const side = right.negate().toArray();
  const rotation = rotationBetween([1, 0, 0], side);
  runtime.moveHand({ position: at.toArray(), rotation }, side);
}

/** Lleva la pieza al final de las pinzas, delante de los ojos. */
function moveTongs(runtime: GameRuntime, camera: Camera): void {
  const position = tongsTip(camera).toArray();
  const rotation = runtime.carrying!.transform.rotation;
  runtime.moveTongs({ position, rotation });
}

/** Coge una pieza pequeña y suelta. Empieza a usarse, como un recipiente. */
function grasp(runtime: GameRuntime, id: EntityId, camera: Camera): void {
  const own = useWorldStore.getState().world.entities[id]!;
  const mould = runtime.mouldOf(own);
  const made = runtime.unmould(own);
  if (made) {
    keepCast(made.piece, made.sources);
    runtime.keepHot(made.piece, made.celsius);
    const notice = `${made.piece.name}: ya es una pieza más de tu laboratorio.`;
    useSessionStore.setState({ notice });
    return grasp(runtime, made.piece.id, camera);
  }
  // Un molde a medio llenar da solo un trozo de metal.
  if (mould?.solid) id = mould.casting;
  stirVessels([id]);
  const { rotation } = useWorldStore.getState().world.entities[id]!.transform;
  runtime.carry(id, { position: tongsTip(camera).toArray(), rotation });
}

/** Deja lo de las pinzas donde se mira, dentro si es un recipiente; al aire, si no hay nada cerca. */
function drop(runtime: GameRuntime, hit: SurfaceHit | null): void {
  const oven = hit && runtime.furnaceAt(hit.point);
  const isCup = (entity: EntityRecord) =>
    getPart(entity.type).chemical && cavityOf(entity) !== null;
  // Un crisol dentro del horno recibe la pieza antes que él.
  const target = hit?.target && isCup(hit.target) ? hit.target : (oven ?? hit?.target ?? null);
  if (oven && !runtime.furnaceOf(oven)!.open) {
    flipSwitch(oven.id);
    const notice = 'Horno abierto: vuelve a pulsar para meterlo.';
    return useSessionStore.setState({ notice });
  }
  if (target && runtime.canPourMetal(target)) {
    if (interiorOf(target)) stirVessels([target.id]);
    runtime.pourMetal(target);
    return;
  }
  const isVessel = target !== null && isCup(target);
  if (isVessel && interiorOf(target)) stirVessels([target.id]);
  const onTop = hit && (isVessel || oven || hit.normal[1] > 0.7);
  if (runtime.release(onTop ? hit.point : null, target)) return;
  const name = runtime.carrying!.name;
  const notice = runtime.mouldOf(target!)?.solid
    ? `Para sacar lo del molde, suelta antes «${name}» en otro sitio.`
    : `${name} no cabe en ${target!.name}.`;
  useSessionStore.setState({ notice });
}

/** Con las manos vacías coge el recipiente; con otro en la mano, le vierte lo que lleva. */
function handle(runtime: GameRuntime, id: EntityId): void {
  stirVessels([id]);
  const { jar, dose } = useSessionStore.getState();
  if (jar !== null) return addTo(runtime, id, jar, dose);
  if (runtime.holding) return runtime.pourInto(id);
  runtime.hold(id);
}

/** A pie: detecta lo que se mira y lo acciona con la tecla E, o con la rueda si es un regulador. En lo demás, la rueda acerca la vista. */
export function AimProbe({ runtime }: { runtime: GameRuntime }) {
  const get = useThree((state) => state.get);
  const wait = useRef(0);
  /** Se mantiene el clic con un recipiente en la mano: se derrama donde se mira. */
  const spilling = useRef(false);

  /** Lo que el jugador tiene al alcance de la mano. */
  const reached = useCallback(() => {
    const { origin, direction } = sightOf(get().camera);
    // Lo que se lleva en la mano ya no está donde se cogió.
    const { holding } = runtime;
    const ignored = holding ? new Set([holding.id]) : undefined;
    const hit = runtime.pick(origin, direction, ignored);
    if (!hit || distance(origin, hit.point) > REACH) return null;
    // Con la puerta cerrada se mira el horno, no lo que tiene dentro.
    const shut = runtime.shutFurnaceAt(hit.point);
    const mould = hit.target && runtime.mouldAround(hit.target.id);
    if (shut || mould) return { ...hit, target: shut ?? mould };
    if (hit.target || hit.onDoor || hit.onGate) return hit;
    return { ...hit, target: runtime.dummyBeside(hit.point) };
  }, [get, runtime]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const session = useSessionStore.getState();
      // Con el mando de un dron en las manos, sus teclas: ver DroneView.
      if (runtime.piloting !== null) return;
      if (isKey(event, 'chase') && !event.repeat && isExploring(session)) {
        if (session.chasing !== null) return endChase();
        if (session.sled && !session.sled.aboard && session.sled.state === 'running')
          return useSessionStore.setState({ chasing: session.sled.id });
        useSessionStore.setState({ zoom: 1 });
        return changeSettings({ thirdPerson: !useSettingsStore.getState().thirdPerson });
      }
      // Desde fuera de una vagoneta no se alcanza nada: E también devuelve la vista.
      if (session.chasing !== null && !event.repeat && isExploring(session)) {
        if (isKey(event, 'use')) return endChase();
        if (isKey(event, 'rewind')) return bringBack(runtime);
        return;
      }
      if (isKey(event, 'guide') && !event.repeat && isExploring(session)) {
        const type = reached()?.target?.type ?? null;
        useSessionStore.setState({ studied: type === session.studied ? null : type });
        return;
      }
      if (isKey(event, 'rewind') && !event.repeat && isExploring(session)) {
        if (runtime.driving !== null && runtime.sledOf(runtime.driving))
          return collectSled(runtime);
      }
      if (isKey(event, 'swap') && isExploring(session) && session.gun) {
        if (!event.repeat) changeAmmo(event.shiftKey ? -1 : 1);
        return;
      }
      if (isKey(event, 'swap') && isExploring(session) && typeof session.aimed === 'string') {
        if (event.repeat) return;
        return swapNext(session.aimed, event.shiftKey ? -1 : 1);
      }
      // Con la palanca de un avión, la tecla de usar es el timón.
      if (session.stick !== null && runtime.driving !== null) {
        if (isKey(event, 'alight') && !event.repeat && isExploring(session)) runtime.leaveVehicle();
        return;
      }
      if (!isKey(event, 'use') || event.repeat || !isExploring(session)) return;
      if (runtime.driving !== null) return runtime.leaveVehicle();
      if (runtime.carrying) {
        event.stopImmediatePropagation();
        return drop(runtime, reached());
      }
      if (session.aimedLoose && typeof session.aimed === 'string')
        return grasp(runtime, session.aimed, get().camera);
      const tub =
        typeof session.aimed === 'string' && useWorldStore.getState().world.entities[session.aimed];
      if (tub && !session.aimedVessel && !session.aimedBroken && isTub(tub)) {
        event.stopImmediatePropagation();
        return openTub(tub.id);
      }
      if (session.aimedVessel && typeof session.aimed === 'string')
        return handle(runtime, session.aimed);
      if (runtime.holding) return runtime.putBack();
      if (session.jar !== null) return useSessionStore.setState({ jar: null });
      const pointed =
        typeof session.aimed === 'string'
          ? useWorldStore.getState().world.entities[session.aimed]
          : undefined;
      const isMeter = pointed !== undefined && getPart(pointed.type).meter !== undefined;
      const isExtinguisher = pointed !== undefined && extinguisherOf(pointed) !== null;
      const hasOther = session.torch !== null || session.extinguisher !== null;
      if (hasOther && (!session.aimed || (isExtinguisher && session.extinguisher !== null))) {
        event.stopImmediatePropagation();
        return dropTool();
      }
      // Con él en la mano se siguen apretando botones: solo se deja si no hay nada que usar.
      if (session.gun && !session.aimed && session.stationAction === null) {
        event.stopImmediatePropagation();
        return dropTool();
      }
      if (isExtinguisher) return takeExtinguisher(pointed.params, pointed.id);
      if (session.meter !== null && (isMeter || !session.aimed)) {
        // Que el frasco o el puesto que haya detrás no atienda la misma pulsación.
        event.stopImmediatePropagation();
        return dropTool();
      }
      if (isMeter) return takeMeter(pointed.type);
      if (!session.aimed) return;
      if (session.aimed === DOOR) return toggleDoor();
      if (session.aimed === GATE) return toggleGate();
      const control = aimedControl(session.aimed)?.control;
      if (session.aimedBroken) mend(runtime, session.aimed);
      else if (session.aimedEmpty) {
        const entity = useWorldStore.getState().world.entities[session.aimed];
        if (entity) refuel(runtime, entity);
      } else if (runtime.isVehicle(session.aimed)) climbIn(runtime, session.aimed);
      else if (pointed && (getPart(pointed.type).remote || dronesFrom(pointed.id).length > 0)) {
        event.stopImmediatePropagation();
        takeControls(runtime, pointed.id);
      } else if (control?.momentary) pressButton(session.aimed);
      else if (control && isSwitch(control)) flipSwitch(session.aimed);
      else toggleRunning(session.aimed);
    };
    const letGo = () => {
      releaseButton();
      spilling.current = false;
      runtime.pourInto(null);
    };
    const onKeyUp = (event: KeyboardEvent) => isKey(event, 'use') && letGo();
    let turning: number | undefined;
    const onWheel = (event: WheelEvent) => {
      const session = useSessionStore.getState();
      if (!isExploring(session)) return;
      if (session.jar !== null) {
        const dose = nextDose(session.dose, event.deltaY < 0 ? 1 : -1);
        return useSessionStore.setState({ dose });
      }
      const found = typeof session.aimed === 'string' ? aimedControl(session.aimed) : undefined;
      // Los astros se miran de cerca: ahí la rueda sola acerca, y el tiempo va con Mayús.
      const zooms = found?.isOrrery && !event.shiftKey;
      if (typeof session.aimed !== 'string' || !found || isSwitch(found.control) || zooms) {
        if (isThirdPerson()) return changeDistance(Math.sign(event.deltaY));
        return useSessionStore.setState({ zoom: zoomAfter(session.zoom, event) });
      }
      if (turning === undefined) beginControl();
      window.clearTimeout(turning);
      turning = window.setTimeout(() => {
        turning = undefined;
        endControl();
      }, WHEEL_PAUSE);
      const { min, max, step } = found.control;
      // Con Mayús, algunos navegadores cuentan el giro como si fuera de lado.
      const roll = -Math.sign(event.deltaY || event.deltaX);
      const change = roll * step * (event.shiftKey && !found.isOrrery ? 10 : 1);
      setControl(session.aimed, clamp(found.value + change, min, max));
    };
    window.addEventListener('keydown', onKeyDown);
    // Pulsar la rueda quita el zoom, también mirando un regulador.
    const onMouseDown = (event: MouseEvent) => {
      if (event.button === 0) spilling.current = runtime.holding !== null;
      if (event.button !== 1 || !isExploring(useSessionStore.getState())) return;
      event.preventDefault();
      useSessionStore.setState({ zoom: 1 });
    };
    const onMouseUp = (event: MouseEvent) => {
      if (event.button === 0) spilling.current = false;
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('wheel', onWheel);
    window.addEventListener('keyup', onKeyUp);
    // Al cambiar de ventana no llega la tecla soltada.
    window.addEventListener('blur', letGo);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', letGo);
      letGo();
      runtime.putBack();
      runtime.release(null);
      if (turning !== undefined) {
        window.clearTimeout(turning);
        endControl();
      }
      useSessionStore.setState({
        aimed: null,
        aimedInfo: null,
        held: null,
        gripped: null,
        aimedLoose: false,
        aimedCast: false,
        poursMetal: false,
        aimedVessel: false,
        jar: null,
        meter: null,
        torch: null,
        extinguisher: null,
        gun: null,
        gunFrom: null,
        taken: null,
        heated: null,
      });
    };
  }, [runtime, reached, get]);

  const isBroken = (id: EntityId) =>
    runtime.isBroken(id) || (runtime.readingOf(id)?.broken ?? false);
  const isEmpty = (entity: EntityRecord) => {
    const tank = runtime.fuelOf(entity);
    return tank !== null && wantsFuel(entity, tank);
  };
  const isVessel = (entity: EntityRecord) =>
    runtime.holding || useSessionStore.getState().jar !== null
      ? runtime.mixtureOf(entity) !== null
      : runtime.canHold(entity) && !isTub(entity);
  const isLoose = (entity: EntityRecord) =>
    !runtime.holding &&
    !getPart(entity.type).remote &&
    useSessionStore.getState().jar === null &&
    (runtime.canCarry(entity) || runtime.canUnmould(entity));
  const findTarget = () => {
    if (!isExploring(useSessionStore.getState()) || runtime.atControls) return null;
    const hit = reached();
    if (!hit) return null;
    if (hit.onDoor) return DOOR;
    if (hit.onGate) return GATE;
    if (!hit.target) return null;
    if (runtime.carrying) return null;
    if (
      isVessel(hit.target) ||
      isTub(hit.target) ||
      isLoose(hit.target) ||
      getPart(hit.target.type).meter ||
      getPart(hit.target.type).remote ||
      extinguisherOf(hit.target)
    )
      return hit.target.id;
    const { control, swaps } = getPart(hit.target.type);
    if (control || swaps || isBroken(hit.target.id) || isEmpty(hit.target)) return hit.target.id;
    const mechanism = mechanismOf(hit.target.id, useWorldStore.getState().world);
    return mechanism && (mechanism.live || canRun(mechanism)) ? hit.target.id : null;
  };

  /** Tensión y límite del enchufe que se mira, y lo que está dando; o la gasolina que queda. */
  const describeSupply = () => {
    const onFoot = isExploring(useSessionStore.getState()) && !runtime.atControls;
    const target = onFoot ? reached()?.target : null;
    const tank = target && runtime.fuelOf(target);
    if (tank) {
      const litres = (value: number) => value.toLocaleString('es', { maximumFractionDigits: 2 });
      const engine = getPart(target.type).strokes ? runtime.engineOf(target.id) : null;
      const left = `Gasolina: ${litres(tank.litres)} de ${litres(tank.capacity)} L`;
      const stroke = engine?.running && describeStroke(engine.angle, engine.speed);
      return stroke ? `${stroke}. ${left}` : left;
    }
    const astro = target && runtime.astroOf(target.id);
    if (target && astro && !astro.orbit) return `${target.name}: los demás giran a su alrededor`;
    if (target && astro?.orbit) {
      const { distance: reach, speed, period } = astro.orbit;
      const shown = (speed / 1000).toLocaleString('es', { maximumSignificantDigits: 3 });
      const lap = period ? `una vuelta en ${formatPeriod(period)}` : 'se escapa';
      return `${target.name}: a ${formatDistance(reach)}, ${shown} km/s, ${lap}${astro.phase ? `. Fase: ${describePhase(astro.phase)}` : ''}`;
    }
    const space = target && runtime.tableOf(target.id);
    if (target && space) return `${target.name}: han pasado ${formatPeriod(space.days * DAY)}`;
    const wetness = target ? runtime.wetnessOf(target.id) : 0;
    if (wetness > 0) return `${target!.name}: mojado, se seca en ${Math.ceil(wetness)} s`;
    const oven = target && runtime.furnaceOf(target);
    if (oven) {
      const shown = (value: number) => value.toLocaleString('es', { maximumFractionDigits: 0 });
      return `${target.name}: ${shown(oven.celsius)} °C de ${shown(oven.target)}`;
    }
    const melt = target && runtime.meltOf(target);
    if (melt && (melt.melted > 0 || melt.cast)) {
      return `${runtime.pieceOf(target).name}: ${describeMelt(melt)}`;
    }
    const mould = target && runtime.mouldOf(target);
    if (mould) return `${target.name}: ${describeMould(mould)}`;
    const mixture = target && runtime.mixtureOf(target);
    if (mixture) return describeMixture(target.name, mixture.reading);
    const supply = target && supplyOf(target);
    if (!supply) return null;
    const { voltage, limit } = supply;
    const shown = (value: number, digits = 0) =>
      value.toLocaleString('es', { maximumFractionDigits: digits });
    const reading = runtime.readingOf(target.id);
    const label = `${target.name}: ${shown(voltage)} V, hasta ${shown(limit)} A (${shown(voltage * limit)} W)`;
    if (reading?.broken) return `${label}. Ha saltado`;
    const current = Math.abs(reading?.current ?? 0);
    if (current < 0.001) return `${label}. Ahora no da corriente`;
    return `${label}. Da ${shown(current, 2)} A, ${shown(current * Math.abs(reading!.voltage))} W`;
  };

  useFrame(({ camera }, delta) => {
    if (runtime.holding) {
      if (isExploring(useSessionStore.getState())) moveHand(runtime, camera);
      else runtime.putBack();
      runtime.spill(spilling.current ? (reached()?.point ?? null) : null);
    }
    if (runtime.carrying) {
      if (isExploring(useSessionStore.getState())) moveTongs(runtime, camera);
      else runtime.release(null);
    }
    const session = useSessionStore.getState();
    if (session.jar !== null && !isExploring(session)) useSessionStore.setState({ jar: null });
    wait.current += delta;
    if (wait.current < INTERVAL) return;
    wait.current = 0;
    const aimed = findTarget();
    const aimedInfo = describeSupply();
    const aimedBroken = typeof aimed === 'string' && isBroken(aimed);
    const pointed = typeof aimed === 'string' && useWorldStore.getState().world.entities[aimed];
    const aimedEmpty = Boolean(pointed && isEmpty(pointed));
    const aimedVessel = Boolean(pointed && !aimedBroken && isVessel(pointed));
    const aimedLoose = Boolean(pointed && isLoose(pointed));
    const aimedCast = Boolean(pointed && runtime.canUnmould(pointed));
    const held = runtime.holding?.name ?? null;
    const gripped = runtime.carrying?.name ?? null;
    const under = runtime.carrying && reached()?.target;
    const poursMetal = Boolean(under && runtime.canPourMetal(under));
    const overflow = runtime.takeOverflow();
    if (overflow > 0.02) {
      const notice = `Ha rebosado un ${Math.round(overflow * 100)} % del metal.`;
      useSessionStore.setState({ notice });
    }
    // Si se aparta la vista del otro recipiente, se deja de verter.
    if (!aimedVessel) runtime.pourInto(null);
    const shown = useSessionStore.getState();
    const motor = typeof aimed === 'string' ? useWorldStore.getState().world.entities[aimed] : null;
    const turns = motor && isMotor(motor) && runtime.isActive(motor.id);
    const aimedSpin = turns ? formatRpm(runtime.outputSpin(motor.id)) : null;
    if (
      aimed !== shown.aimed ||
      aimedBroken !== shown.aimedBroken ||
      aimedEmpty !== shown.aimedEmpty ||
      aimedSpin !== shown.aimedSpin ||
      aimedInfo !== shown.aimedInfo ||
      aimedVessel !== shown.aimedVessel ||
      held !== shown.held ||
      gripped !== shown.gripped ||
      aimedLoose !== shown.aimedLoose ||
      aimedCast !== shown.aimedCast ||
      poursMetal !== shown.poursMetal
    ) {
      useSessionStore.setState({
        ...{ aimed, aimedBroken, aimedEmpty, aimedSpin, aimedInfo, aimedVessel, held },
        ...{ gripped, aimedLoose, aimedCast, poursMetal },
      });
    }
  });
  return null;
}
