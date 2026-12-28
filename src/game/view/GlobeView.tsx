import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { type BufferGeometry, type Group, Matrix4, type Mesh } from 'three';
import { scale, type Vec3 } from '@/core/math';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { GLOBE, GLOBE_CENTER, globeDays } from '@/entities/astronomy/globe';
import { controlOf } from '@/systems/electricity/terminals';
import { eclipticAt, horizonAt, sunAt, type Horizon } from '@/systems/astronomy/ephemeris';
import { FollowPiece } from './FollowPiece';
import { figuresOf, linesOf, pointsOf, starsOf, useSkyData } from './skyData';
import type { SkyData } from '@/systems/astronomy/skyCatalog';

/** Las más débiles que se ponen en la bola. */
const FAINTEST = 4;

/** Giro del sistema ecuatorial al de quien mira. */
export const matrixOf = ({ east, zenith, north }: Horizon): Matrix4 =>
  new Matrix4().set(...east, 0, ...zenith, 0, ...scale(north, -1), 0, 0, 0, 0, 1);

const circle = (at: (degrees: number) => Vec3) =>
  linesOf([Array.from({ length: 121 }, (_, i) => at(i * 3))]);
const equatorAt = (degrees: number): Vec3 => {
  const angle = (degrees * Math.PI) / 180;
  return [Math.cos(angle), Math.sin(angle), 0];
};

function Curve({
  geometry,
  color,
  opacity,
}: {
  geometry: BufferGeometry;
  color: string;
  opacity: number;
}) {
  return (
    <lineSegments geometry={geometry}>
      <lineBasicMaterial color={color} transparent opacity={opacity} />
    </lineSegments>
  );
}

function Globe({
  entity,
  data,
  runtime,
}: {
  entity: EntityRecord;
  data: SkyData;
  runtime: GameRuntime;
}) {
  const hour = useWorldStore(({ world }) => controlOf(world, entity));
  const { radius: r, latitude, day } = entity.params;
  const radius = r!;
  const curves = useMemo(
    () => ({
      stars: pointsOf(starsOf(data, FAINTEST)),
      figures: figuresOf(data),
      equator: circle(equatorAt),
      ecliptic: circle(eclipticAt),
    }),
    [data],
  );
  useEffect(() => () => Object.values(curves).forEach((geometry) => geometry.dispose()), [curves]);
  const turning = useRef<Group>(null);
  const sun = useRef<Mesh>(null);
  useFrame(() => {
    const days = globeDays(day!, hour);
    turning.current?.matrix.copy(matrixOf(horizonAt(days, latitude!)));
    if (turning.current) turning.current.matrixWorldNeedsUpdate = true;
    sun.current?.position.set(...sunAt(days));
  });
  return (
    <FollowPiece id={entity.id} runtime={runtime}>
      <group position={[0, GLOBE_CENTER * radius, 0]} scale={radius}>
        <mesh renderOrder={1}>
          <sphereGeometry args={[1, 48, 32]} />
          <meshBasicMaterial color="#12305c" transparent opacity={0.32} depthWrite={false} />
        </mesh>
        <group ref={turning} matrixAutoUpdate={false}>
          <points geometry={curves.stars} renderOrder={2}>
            <pointsMaterial vertexColors size={3} sizeAttenuation={false} />
          </points>
          <Curve geometry={curves.figures} color="#6f9fd8" opacity={0.45} />
          <Curve geometry={curves.equator} color="#ff5d5d" opacity={1} />
          <Curve geometry={curves.ecliptic} color="#ffc247" opacity={1} />
          {/* Eje: por donde sale, los polos del cielo. */}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.008, 0.008, 2.16, 12]} />
            <meshStandardMaterial color="#c9ced2" metalness={0.6} roughness={0.4} />
          </mesh>
          <mesh ref={sun}>
            <sphereGeometry args={[0.05, 20, 14]} />
            <meshBasicMaterial color="#ffd54a" />
          </mesh>
        </group>
        {/* El norte del horizonte. */}
        <mesh position={[0, GLOBE.ring, -1.12]}>
          <boxGeometry args={[0.05, 0.05, 0.12]} />
          <meshBasicMaterial color="#ff7a1a" />
        </mesh>
      </group>
    </FollowPiece>
  );
}

/** El cielo de las esferas celestes: gira con la hora, el día y la latitud de cada una. */
export function GlobeView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const globes = useMemo(
    () => Object.values(entities).filter(({ type }) => type === GLOBE.type),
    [entities],
  );
  const data = useSkyData(globes.length > 0);
  if (!data) return null;
  return globes.map((entity) => (
    <Globe key={entity.id} entity={entity} data={data} runtime={runtime} />
  ));
}
