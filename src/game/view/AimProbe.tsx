import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef } from 'react';
import { Vector3 } from 'three';
import { clamp, distance } from '@/core/math';
import { formatRpm } from '@/core/rpm';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { getPart, isMotor, supplyOf } from '@/entities/registry';
import type { EntityId, EntityRecord } from '@/entities/types';
import {
  beginControl,
  endControl,
  flipSwitch,
  isSwitch,
  pressButton,
  releaseButton,
  setControl,
  toggleRunning,
} from '@/state/editorActions';
import { refuel, wantsFuel } from '@/state/refuel';
import { DOOR, isExploring, toggleDoor, useSessionStore } from '@/state/sessionStore';
import { isKey } from '@/state/keys';
import { useWorldStore } from '@/state/worldStore';
import { controlOf } from '@/systems/electricity/terminals';
import { describeStroke } from '@/systems/engines/strokes';
import { hasPower, mechanismOf } from '@/systems/mechanics/mechanisms';

const INTERVAL = 0.1;
/** Metros a los que alcanza la mano del jugador. */
const REACH = 4;
/** Milisegundos sin mover la rueda para dar por terminado un ajuste: se deshace de una vez. */
const WHEEL_PAUSE = 400;

function aimedControl(id: EntityId) {
  const { world } = useWorldStore.getState();
  const entity = world.entities[id];
  const control = entity && getPart(entity.type).control;
  return control && { control, value: controlOf(world, entity) };
}

/** Lo arranca si hace falta y se sube. */
function climbIn(runtime: GameRuntime, id: EntityId): void {
  if (!mechanismOf(id, useWorldStore.getState().world)?.live) toggleRunning(id);
  if (runtime.board(id)) return;
  const notice = 'Está fijado a su sitio: suéltalo en el inspector para conducirlo.';
  useSessionStore.setState({ notice });
}

/** A pie: detecta lo que se mira y lo acciona con la tecla E, o con la rueda si es un regulador. */
export function AimProbe({ runtime }: { runtime: GameRuntime }) {
  const get = useThree((state) => state.get);
  const wait = useRef(0);

  /** Lo que el jugador tiene al alcance de la mano. */
  const reached = useCallback(() => {
    const { camera } = get();
    const origin = camera.position.toArray();
    const hit = runtime.pick(origin, camera.getWorldDirection(new Vector3()).toArray());
    return hit && distance(origin, hit.point) <= REACH ? hit : null;
  }, [get, runtime]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const session = useSessionStore.getState();
      if (isKey(event, 'guide') && !event.repeat && isExploring(session)) {
        const type = reached()?.target?.type ?? null;
        useSessionStore.setState({ studied: type === session.studied ? null : type });
        return;
      }
      if (!isKey(event, 'use') || event.repeat || !isExploring(session)) return;
      if (runtime.driving !== null) return runtime.leaveVehicle();
      if (!session.aimed) return;
      if (session.aimed === DOOR) return toggleDoor();
      const control = aimedControl(session.aimed)?.control;
      if (session.aimedBroken) runtime.repair(session.aimed);
      else if (session.aimedEmpty) {
        const entity = useWorldStore.getState().world.entities[session.aimed];
        if (entity) refuel(runtime, entity);
      } else if (runtime.isVehicle(session.aimed)) climbIn(runtime, session.aimed);
      else if (control?.momentary) pressButton(session.aimed);
      else if (control && isSwitch(control)) flipSwitch(session.aimed);
      else toggleRunning(session.aimed);
    };
    const onKeyUp = (event: KeyboardEvent) => isKey(event, 'use') && releaseButton();
    let turning: number | undefined;
    const onWheel = (event: WheelEvent) => {
      const session = useSessionStore.getState();
      if (!isExploring(session) || typeof session.aimed !== 'string') return;
      const found = aimedControl(session.aimed);
      if (!found || isSwitch(found.control)) return;
      if (turning === undefined) beginControl();
      window.clearTimeout(turning);
      turning = window.setTimeout(() => {
        turning = undefined;
        endControl();
      }, WHEEL_PAUSE);
      const { min, max, step } = found.control;
      const change = -Math.sign(event.deltaY) * step * (event.shiftKey ? 10 : 1);
      setControl(session.aimed, clamp(found.value + change, min, max));
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('wheel', onWheel);
    window.addEventListener('keyup', onKeyUp);
    // Al cambiar de ventana no llega la tecla soltada.
    window.addEventListener('blur', releaseButton);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', releaseButton);
      releaseButton();
      if (turning !== undefined) {
        window.clearTimeout(turning);
        endControl();
      }
      useSessionStore.setState({ aimed: null, aimedInfo: null });
    };
  }, [runtime, reached]);

  const isBroken = (id: EntityId) => runtime.readingOf(id)?.broken ?? false;
  const isEmpty = (entity: EntityRecord) => {
    const tank = runtime.fuelOf(entity);
    return tank !== null && wantsFuel(entity, tank);
  };
  const findTarget = () => {
    if (!isExploring(useSessionStore.getState()) || runtime.driving !== null) return null;
    const hit = reached();
    if (!hit) return null;
    if (hit.onDoor) return DOOR;
    if (!hit.target) return null;
    if (getPart(hit.target.type).control || isBroken(hit.target.id) || isEmpty(hit.target))
      return hit.target.id;
    const mechanism = mechanismOf(hit.target.id, useWorldStore.getState().world);
    return mechanism && (mechanism.live || hasPower(mechanism)) ? hit.target.id : null;
  };

  /** Tensión y límite del enchufe que se mira, y lo que está dando; o la gasolina que queda. */
  const describeSupply = () => {
    const onFoot = isExploring(useSessionStore.getState()) && runtime.driving === null;
    const target = onFoot ? reached()?.target : null;
    const tank = target && runtime.fuelOf(target);
    if (tank) {
      const litres = (value: number) => value.toLocaleString('es', { maximumFractionDigits: 2 });
      const engine = getPart(target.type).strokes ? runtime.engineOf(target.id) : null;
      const left = `Gasolina: ${litres(tank.litres)} de ${litres(tank.capacity)} L`;
      const stroke = engine?.running && describeStroke(engine.angle, engine.speed);
      return stroke ? `${stroke}. ${left}` : left;
    }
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

  useFrame((_, delta) => {
    wait.current += delta;
    if (wait.current < INTERVAL) return;
    wait.current = 0;
    const aimed = findTarget();
    const aimedInfo = describeSupply();
    const aimedBroken = typeof aimed === 'string' && isBroken(aimed);
    const pointed = typeof aimed === 'string' && useWorldStore.getState().world.entities[aimed];
    const aimedEmpty = Boolean(pointed && isEmpty(pointed));
    const shown = useSessionStore.getState();
    const motor = typeof aimed === 'string' ? useWorldStore.getState().world.entities[aimed] : null;
    const turns = motor && isMotor(motor) && runtime.isActive(motor.id);
    const aimedSpin = turns ? formatRpm(runtime.outputSpin(motor.id)) : null;
    if (
      aimed !== shown.aimed ||
      aimedBroken !== shown.aimedBroken ||
      aimedEmpty !== shown.aimedEmpty ||
      aimedSpin !== shown.aimedSpin ||
      aimedInfo !== shown.aimedInfo
    ) {
      useSessionStore.setState({ aimed, aimedBroken, aimedEmpty, aimedSpin, aimedInfo });
    }
  });
  return null;
}
