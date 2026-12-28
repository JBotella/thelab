import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Matrix4, type InstancedMesh } from 'three';
import { add, scale, type Vec3 } from '@/core/math';
import { getPart } from '@/entities/registry';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';
import { sound } from '@/engine/audio/SoundEngine';
import { enduranceOf } from '@/systems/thermal/endurance';
import type { Failure } from '@/systems/electricity/Circuit';

const PUFFS = 48;
/** Segundos que tarda en deshacerse una bocanada. */
const LIFE = 2.2;
const BURST = 9;
/** Segundos entre las bocanadas de lo que se ha quemado. */
const WISP = 0.5;
/** Metros por segundo. */
const RISE = 0.45;

interface Puff {
  readonly origin: Vec3;
  readonly drift: Vec3;
  readonly size: number;
  age: number;
}

/** Avisa de lo que se estropea y le saca humo. */
export function FailureView({ runtime }: { runtime: GameRuntime }) {
  const ref = useRef<InstancedMesh>(null);
  const puffs = useRef<Puff[]>([]);
  const wait = useRef(0);
  const entities = useWorldStore((state) => state.world.entities);
  const wired = useMemo(
    () =>
      Object.values(entities).filter(
        (entity) => getPart(entity.type).electrical || enduranceOf(entity) !== null,
      ),
    [entities],
  );

  const smoke = (origin: Vec3, size: number, delay = 0) => {
    const spread = () => (Math.random() - 0.5) * size;
    puffs.current.push({
      origin: add(origin, [spread(), 0, spread()]),
      drift: [spread() * 0.6, RISE * Math.sqrt(size), spread() * 0.6],
      size: size * (0.5 + Math.random() * 0.5),
      age: -delay,
    });
    if (puffs.current.length > PUFFS) puffs.current.shift();
  };
  /** Tamaño aproximado de una pieza, por el de sus bornes. */
  const sizeOf = (id: string) => {
    const entity = entities[id];
    const terminal = entity && getPart(entity.type).electrical?.(entity.params).ports[0]?.[0];
    return (terminal?.size ?? 0.02) * 9;
  };

  const announce = (failure: Failure) => {
    sound.breakage();
    if ('entity' in failure) {
      const entity = entities[failure.entity];
      if (!entity) return;
      const { celsius, wet } = failure;
      const short = {
        notice:
          'se ha cortocircuitado. El agua conduce, y a más de 50 V es peligrosa. Con corriente, CO₂',
      };
      const { notice = 'se ha quemado' } = wet
        ? short
        : celsius === undefined
          ? (getPart(entity.type).failure ?? {})
          : {
              notice: `se ha estropeado por el calor, a ${Math.round(celsius)} °C. Se podrá reparar cuando se enfríe`,
            };
      const pose = runtime.poseOf(entity.id) ?? entity.transform;
      for (let i = 0; i < BURST; i++) smoke(pose.position, sizeOf(entity.id), i * 0.06);
      useSessionStore.setState({ notice: `${entity.name}: ${notice}.` });
      return;
    }
    const link = useWorldStore.getState().world.connections[failure.cable];
    const [a, b] = [link?.a, link?.b].map((id) => (id ? runtime.poseOf(id)?.position : undefined));
    if (!link || !a || !b) return;
    for (let i = 0; i < BURST; i++) smoke(scale(add(a, b), 0.5), sizeOf(link.a), i * 0.06);
    useSessionStore.setState({
      notice: 'Un cable se ha fundido: lleva demasiada corriente para su sección.',
    });
  };

  useFrame((_, delta) => {
    const mesh = ref.current;
    if (!mesh) return;
    for (const failure of runtime.takeFailures()) announce(failure);

    wait.current += delta;
    if (wait.current > WISP) {
      wait.current = 0;
      for (const { id, type } of wired) {
        // Lo que está hecho para saltar no echa humo.
        if (!getPart(type).failure && runtime.isBroken(id)) {
          smoke(runtime.poseOf(id)!.position, sizeOf(id) * 0.7);
        }
      }
    }
    if (puffs.current.length === 0) {
      mesh.count = 0;
      return;
    }
    for (const puff of puffs.current) puff.age += delta;
    puffs.current = puffs.current.filter(({ age }) => age < LIFE);
    const matrix = new Matrix4();
    puffs.current.forEach(({ origin, drift, size, age }, i) => {
      const t = Math.max(0, age) / LIFE;
      // Crece deprisa y se deshace despacio.
      const radius = size * Math.min(1, t * 4) * (1 - t);
      const position = add(origin, scale(drift, Math.max(0, age)));
      mesh.setMatrixAt(i, matrix.makeScale(radius, radius, radius).setPosition(...position));
    });
    mesh.count = puffs.current.length;
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, PUFFS]} frustumCulled={false}>
      <icosahedronGeometry args={[1, 2]} />
      <meshLambertMaterial color="#5d6265" transparent opacity={0.42} depthWrite={false} />
    </instancedMesh>
  );
}
