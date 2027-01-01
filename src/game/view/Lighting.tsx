import { Environment, Lightformer } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Color, MathUtils, Object3D, type DirectionalLight } from 'three';
import { add, cross, dot, scale, type Vec3 } from '@/core/math';
import { isLightOn, lightZones, NORMAL_CONDITIONS, type LightZone } from '@/entities/simulation';
import { weatherOf } from '@/entities/weather';
import {
  ANNEX,
  CHEMISTRY,
  ELECTRONICS,
  PATH_EDGE,
  OBSERVATORY,
  PHYSICS,
  TUNNEL_HALL,
  ROOM,
  roomCenter,
  STORAGE,
  YARD,
} from '@/game/level/dimensions';
import { SUN_TARGET } from '@/game/level/sun';
import { isNearFields } from '@/game/level/fields';
import { UNDERGROUND, zoneAt } from '@/game/level/zones';
import { LAMP_POSTS } from '@/game/level/yard';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useRulesNow } from '@/state/daylight';
import { setDoorLift, setZoneLight } from './zoneLight';

const SIDE_LIGHTS = [
  { zone: 'chemistry', room: CHEMISTRY, power: 24 },
  { zone: 'electronics', room: ELECTRONICS, power: 24 },
  // La de física, con menos luz: así se ven los rayos.
  { zone: 'physics', room: PHYSICS, power: 12 },
  { zone: 'storage', room: STORAGE, power: 24 },
] as const;
const HALL_LIGHTS: readonly { position: Vec3; power: number; reach: number; color: string }[] = [
  { position: [10.7, 2.5, 4.4], power: 7, reach: 6, color: '#ffd9a6' },
  { position: [8.5, 4, -2], power: 16, reach: 10, color: '#fff0dc' },
  { position: [-8, 4.3, 1], power: 16, reach: 10, color: '#fff0dc' },
];

const UPPER_LIGHTS: readonly Vec3[] = [
  [-2, 7, -12.5],
  [11, 7, -12.5],
];

/** Con una zona apagada, sus mismas luces hacen de emergencia: pocas y verdes. */
const EMERGENCY = '#7fe0a6';
const EMERGENCY_SHARE = 0.09;

/** m del sol que se dibuja a lo que alumbra. */
const SUN_DISTANCE = 75;
/** m que salta el centro de las sombras lejos de la nave. */
const SHADOW_STEP = 20;
/** Todo lo que puede dar sombra o recibirla: la nave, las salas, el patio y las fachadas que dan a él. */
const CORNERS: readonly Vec3[] = [OBSERVATORY.x[1] - 0.4, YARD.right + 1].flatMap((x) =>
  [0, Math.max(ROOM.height, ANNEX.height) + 0.5].flatMap((y) =>
    [PATH_EDGE.north - 1, YARD.to + 1].map((z): Vec3 => [x, y, z]),
  ),
);

/** Encuadre de la cámara de sombras: lo justo para que quepa todo, venga el sol de donde venga. */
function shadowFrame(toSun: Vec3) {
  const across = cross([0, 0, -1], toSun);
  const right = scale(across, 1 / Math.hypot(...across));
  const up = cross(toSun, right);
  const spread = (axis: Vec3) => {
    const along = CORNERS.map((corner) => dot(add(corner, scale(SUN_TARGET, -1)), axis));
    return [Math.min(...along), Math.max(...along)] as const;
  };
  return { x: spread(right), y: spread(up) };
}

/** Parte de la luz del día que entra en cada zona de dentro: por lucernarios, ventanas o la puerta. */
const DAYLIGHT = {
  hall: 1,
  upper: 0.9,
  electronics: 0.5,
  chemistry: 0.15,
  physics: 0.15,
  storage: 0.15,
  basement: 0.02,
  annex: 0.5,
  fields: 0.4,
  darkrooms: 0,
  observatory: 0.35,
  tunnel: 0.4,
} as const;
/** Lo que rebota de sus luces: en una sala cerrada, de día y de noche lo mismo. */
const BOUNCE = {
  hall: 0.45,
  upper: 0.45,
  electronics: 0.7,
  chemistry: 0.8,
  physics: 0.6,
  storage: 0.8,
  basement: 0.7,
  annex: 0.5,
  fields: 0.6,
  darkrooms: 0.6,
  observatory: 0.6,
  tunnel: 0.6,
};
/**
 * La otra nave no tiene luces propias: cada una se pagaría en todo lo que se dibuja. Al acercarse a
 * ella le prestan las suyas las salas que desde allí no se ven.
 */
const ANNEX_LIGHTS: Readonly<Partial<Record<LightZone, Vec3>>> = {
  chemistry: [-41, 6.4, -12],
  physics: [-32, 6.4, -18],
  storage: [-41, 6.4, -25.5],
};
/** Y las del sótano, que tampoco se ven desde allí. */
const ANNEX_MORE: readonly Vec3[] = [
  [-33, 6.4, -33.5],
  [-41, 6.4, -40.5],
];
/** m de alcance de una luz apagada: nada le queda cerca, y así no se calcula. */
const OFF = 0.01;
const ANNEX_POWER = 60;
const ANNEX_REACH = 18;
/** Y las mismas, al bajar al sótano, a las salas de debajo de los laboratorios. */
const CELLAR_LIGHTS: Readonly<Partial<Record<LightZone, Vec3>>> = {
  chemistry: [-7, -1.6, -12.8],
  physics: [2, -1.6, -12.4],
  storage: [12.7, -1.6, -12.4],
};
/** Las de «Campos y partículas»: cuatro en la sala central y una en cada sala. */
const FIELDS_LIGHTS: Readonly<Partial<Record<LightZone, Vec3>>> = {
  electronics: [-10.65, 3.3, -48],
  chemistry: [-10.65, 3.3, -38],
  physics: [12.65, 3.3, -48],
  storage: [12.65, 3.3, -38],
};
const FIELDS_HALL_LIGHTS: readonly Vec3[] = [
  [-2, 6.6, -47.5],
  [4, 6.6, -47.5],
  [-2, 6.6, -38],
  [4, 6.6, -38],
];
/** Las de Astronomía. */
const OBSERVATORY_LIGHTS: Readonly<Partial<Record<LightZone, Vec3>>> = {
  chemistry: [-40.5, 5.6, 0],
  physics: [-31.5, 5.6, -1],
  storage: [-35, 5.6, 7.2],
};
/** Las de la nave del túnel de viento: entre quien mira y lo que se prueba. */
const TUNNEL_LIGHTS: Readonly<Partial<Record<LightZone, Vec3>>> = {
  chemistry: [-3.2, 4.5, 64.5],
  physics: [-3.2, 4.5, 71],
  storage: [-3.2, 4.5, 78.5],
};
/** m alrededor de ella a los que ya se ve por dentro. */
const TUNNEL_SEEN = 22;
/** Lo que se presta al ir a cada sitio. */
const LOANS = {
  annex: { at: ANNEX_LIGHTS, power: ANNEX_POWER, reach: ANNEX_REACH },
  basement: { at: CELLAR_LIGHTS, power: 26, reach: 12 },
  fields: { at: FIELDS_LIGHTS, power: 26, reach: 12 },
  observatory: { at: OBSERVATORY_LIGHTS, power: 62, reach: 16 },
  tunnel: { at: TUNNEL_LIGHTS, power: 42, reach: 13 },
} as const;
/** El sótano: el centro, el túnel y la cámara. */
const BASEMENT_LIGHTS: readonly Vec3[] = [
  [-5, -2, -3.5],
  [4, -2, -1],
];

export function Lighting({ runtime }: { runtime: GameRuntime }) {
  const rules = useRulesNow();
  const weather = useMemo(() => weatherOf(rules), [rules]);
  const { toSun, direct, diffuse, dark } = weather;
  const isOn = (zone: LightZone) => isLightOn(rules.lights, zone, dark);
  // El ojo se acostumbra: con la cuarta parte de luz se ve la mitad de claro.
  const seen = (light: number) => Math.sqrt(light / NORMAL_CONDITIONS.sun);
  const daylight = Math.min(1, seen(direct + diffuse * 1.6));
  const sunColor = useMemo(
    () => new Color('#ff9a4d').lerp(new Color('#ffe2b8'), MathUtils.smoothstep(toSun[1], 0, 0.45)),
    [toSun],
  );
  const frame = useMemo(() => shadowFrame(toSun), [toSun]);
  const [sunTarget] = useState(() => {
    const target = new Object3D();
    target.position.set(...SUN_TARGET);
    return target;
  });

  const [visited, setVisited] = useState<keyof typeof LOANS | null>(null);
  useFrame(({ camera }) => {
    const { x, y, z } = camera.position;
    const near = x < PATH_EDGE.west + 2 && x > ANNEX.x[0] - 12 && z > ANNEX.z[0] - 12 && z < 12;
    const isNorth = z < PATH_EDGE.north - 0.5 && isNearFields(x, z);
    // Desde delante de su puerta ya se ve por dentro.
    const isHome = z > OBSERVATORY.z[0] - 0.3 && z < 12 && x > -45 && x < PATH_EDGE.west + 2;
    const { x: across, z: along } = TUNNEL_HALL;
    const isByTunnel =
      x > across[0] - TUNNEL_SEEN &&
      x < across[1] + TUNNEL_SEEN &&
      z > along[0] - TUNNEL_SEEN / 2 &&
      z < along[1] + TUNNEL_SEEN;
    const place =
      y < UNDERGROUND
        ? 'basement'
        : isHome
          ? 'observatory'
          : near
            ? 'annex'
            : isNorth
              ? 'fields'
              : isByTunnel
                ? 'tunnel'
                : null;
    if (place !== visited) setVisited(place);
  });

  const sun = useRef<DirectionalLight>(null);
  // Al moverse el sol cambia lo que abarcan sus sombras. Sin rehacer la luz: el mapa es enorme.
  const isSunny = direct > 0;
  const get = useThree((state) => state.get);
  useLayoutEffect(() => {
    sun.current?.shadow.camera.updateProjectionMatrix();
    if (isSunny) get().gl.shadowMap.needsUpdate = true;
  }, [frame, get, isSunny]);
  // Lejos de la nave, lo que cubren las sombras va con quien mira, a saltos para que no tiemblen.
  useFrame(({ camera, gl }) => {
    const { x, z } = camera.position;
    const isAway =
      x < YARD.left - 1 || z > YARD.to + 25 || Math.abs(x - SUN_TARGET[0]) > 70 || z < -60;
    const snap = (n: number) => Math.round(n / SHADOW_STEP) * SHADOW_STEP;
    const center: Vec3 = isAway ? [snap(x), 0, snap(z)] : SUN_TARGET;
    if (sunTarget.position.x === center[0] && sunTarget.position.z === center[2]) return;
    sunTarget.position.set(...center);
    sun.current?.position.set(...add(center, scale(toSun, SUN_DISTANCE)));
    gl.shadowMap.needsUpdate = true;
  });

  // La luz que rebota es la de cada zona, se mire desde donde se mire.
  useFrame((_, delta) => {
    setDoorLift(runtime.doorLift);
    const blend = 1 - Math.exp(-Math.min(delta, 0.1) * 5);
    for (const zone of lightZones) {
      if (zone === 'dome') {
        // Sin ventanas: solo su luz, y a oscuras para ver las estrellas.
        setZoneLight(zone, isOn(zone) ? 0.8 : 0.2, isOn(zone) ? 0.8 : 0.12, blend);
        continue;
      }
      if (zone === 'yard') {
        const base = MathUtils.lerp(isOn(zone) ? 0.25 : 0.12, 0.45, daylight);
        setZoneLight(zone, base + 0.85 * daylight, Math.max(daylight, 0.18), blend);
        continue;
      }
      const day = daylight * DAYLIGHT[zone];
      // Los rayos de la bobina alumbran su nave: se nota con las luces apagadas.
      const flash = zone === 'fields' && runtime.tesla.arcs.length > 0 ? 0.35 * Math.random() : 0;
      const base = (isOn(zone) ? BOUNCE[zone] : zone === 'darkrooms' ? 0.4 : 0.2) + flash;
      // Los reflejos son de las lámparas y las ventanas: apagadas y de noche, casi ninguno.
      setZoneLight(zone, base + 0.85 * day, isOn(zone) ? 1 : Math.max(day, 0.1), blend);
    }
  });

  const lamp = (zone: LightZone, power: number, color: string) =>
    isOn(zone)
      ? { intensity: power, color }
      : { intensity: power * EMERGENCY_SHARE, color: EMERGENCY };

  return (
    <>
      <hemisphereLight args={[dark ? '#8fa6d8' : '#dfeaf0', '#7d766c', 1]} />

      {/* Entra por los lucernarios y por la persiana. */}
      <primitive object={sunTarget} />
      <directionalLight
        ref={sun}
        position={add(sunTarget.position.toArray(), scale(toSun, SUN_DISTANCE))}
        target={sunTarget}
        color={sunColor}
        intensity={5.5 * seen(direct)}
        castShadow
        shadow-mapSize={[3680, 3120]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        // Alineada con los muros: así el mapa abarca lo justo.
        shadow-camera-up={[0, 0, -1]}
        shadow-camera-left={frame.x[0]}
        shadow-camera-right={frame.x[1]}
        shadow-camera-top={frame.y[1]}
        shadow-camera-bottom={frame.y[0]}
        shadow-camera-near={1}
        shadow-camera-far={SUN_DISTANCE * 2}
      />

      {/* Luz de las luminarias sobre la zona de construcción: ancla los objetos al suelo. */}
      <spotLight
        position={[0.5, 6.7, 0.5]}
        angle={1.05}
        penumbra={0.9}
        intensity={isOn('hall') ? 120 : 0}
        decay={1.8}
        color="#fff0dc"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
      />
      {HALL_LIGHTS.map(({ position, power, reach, color }) => (
        <pointLight
          key={position.join()}
          position={position}
          distance={reach}
          {...lamp('hall', power, color)}
        />
      ))}
      {SIDE_LIGHTS.map(({ zone, room, power }) => {
        const loan = visited && LOANS[visited];
        const lent = loan?.at[zone];
        return (
          <pointLight
            key={zone}
            position={lent ?? add(roomCenter(room), [0, 3.4, 0])}
            distance={lent ? loan!.reach : 8.5}
            {...(lent ? lamp(zoneAt(lent), loan!.power, '#f2fbff') : lamp(zone, power, '#f2fbff'))}
          />
        );
      })}
      {[...UPPER_LIGHTS, ...BASEMENT_LIGHTS].map((own, i) => {
        const isUpper = i < UPPER_LIGHTS.length;
        const isAnnexed = visited === 'annex' && !isUpper;
        const isLent = visited === 'fields' || isAnnexed;
        const lent = isAnnexed ? ANNEX_MORE[i - UPPER_LIGHTS.length] : FIELDS_HALL_LIGHTS[i];
        return (
          <pointLight
            key={own.join()}
            position={isLent ? lent! : own}
            distance={isAnnexed ? ANNEX_REACH : isLent ? 15 : isUpper ? 13 : 12}
            {...(isLent
              ? lamp(isAnnexed ? 'annex' : 'fields', isAnnexed ? ANNEX_POWER : 45, '#f2fbff')
              : isUpper
                ? lamp('upper', 26, '#fff4e4')
                : lamp('basement', 20, '#f4f7ff'))}
          />
        );
      })}
      {/* Siempre están: cambiar cuántas luces hay obliga a preparar otra vez todos los shaders. */}
      {LAMP_POSTS.map(([x, z]) => (
        <pointLight
          key={`${x},${z}`}
          position={[x, 4.7, z]}
          intensity={isOn('yard') ? 70 : 0}
          distance={isOn('yard') ? 17 : OFF}
          color="#ffd6a0"
        />
      ))}

      {/* Reflejos para los metales: generados en local y renderizados una sola vez. */}
      <Environment resolution={128} frames={1} environmentIntensity={0.8}>
        <color attach="background" args={['#59666b']} />
        {[-5, 0, 5].map((z) => (
          <Lightformer key={z} position={[0, 5, z]} scale={[16, 0.8, 1]} intensity={5} />
        ))}
        <Lightformer position={[0, 1, 9]} scale={[8, 4, 1]} intensity={1.2} color="#cfe4ee" />
        <Lightformer position={[10, 1, 0]} scale={[6, 3, 1]} intensity={1.2} color="#ffc48a" />
      </Environment>
    </>
  );
}
