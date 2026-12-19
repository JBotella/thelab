import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Vector3, type BufferGeometry, type Mesh, type MeshStandardMaterial } from 'three';
import { clamp, rotate, type Transform } from '@/core/math';
import { createCable, shapeCable, type CableEnd } from '@/engine/rendering/cableGeometry';
import type { ConnectionRecord } from '@/entities/connections';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { cableEnd, toWorld } from '@/systems/electricity/terminals';
import { FollowPiece } from './FollowPiece';

const COLORS = {
  plus: '#c8392f',
  minus: '#24282b',
  neutral: '#d99a2b',
  cord: '#31373b',
  burnt: '#0c0b0a',
} as const;
/** A/mm² a partir de los que el cable empieza a ponerse al rojo, y con los que lo está del todo. */
const WARM = 12;
const GLOWING = 60;

function colorOf({ kind, terminals }: ConnectionRecord): string {
  if (kind === 'cord') return COLORS.cord;
  if (terminals?.some((id) => id.endsWith('+'))) return COLORS.plus;
  return terminals?.some((id) => id.endsWith('-')) ? COLORS.minus : COLORS.neutral;
}

interface CableViewProps {
  link: ConnectionRecord;
  from: EntityRecord;
  to: EntityRecord;
  runtime: GameRuntime;
}

/** Sigue a sus dos piezas y se pone al rojo si lleva demasiada corriente para su sección. */
export function CableView({ link, from, to, runtime }: CableViewProps) {
  const meshRef = useRef<Mesh<BufferGeometry, MeshStandardMaterial>>(null);
  const geometry = useMemo(() => createCable(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const drawn = useRef<readonly unknown[]>([]);
  const ends = useMemo(() => {
    const [start, end] = link.terminals ?? ['', ''];
    return [cableEnd(link, from, start), cableEnd(link, to, end)] as const;
  }, [link, from, to]);

  useFrame(() => {
    const mesh = meshRef.current;
    const [poseA, poseB] = [runtime.poseOf(from.id), runtime.poseOf(to.id)];
    const [a, b] = ends;
    if (!mesh || !poseA || !poseB || !a || !b) return;
    const amperes = runtime.cableCurrent(link);
    const melted = amperes === null;
    const density = (amperes ?? 0) / link.params.section!;
    mesh.material.emissiveIntensity = 2 * clamp((density - WARM) / (GLOWING - WARM), 0, 1);

    mesh.material.color.set(melted ? COLORS.burnt : colorOf(link));
    const current = [poseA, poseB, ends, melted];
    if (current.every((value, i) => value === drawn.current[i])) return;
    drawn.current = current;
    const end = (pose: Transform, { point }: { point: typeof a.point }): CableEnd => ({
      point: new Vector3(...toWorld(pose, point)),
      direction: new Vector3(...rotate(pose.rotation, [0, 1, 0])),
    });
    const radius = Math.min(a.size, b.size) * (link.kind === 'cord' ? 0.75 : 0.4);
    shapeCable(geometry, end(poseA, a), end(poseB, b), radius, melted);
  });

  return (
    <>
      <mesh ref={meshRef} geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial roughness={0.6} emissive="#ff3b12" emissiveIntensity={0} />
      </mesh>
      {link.kind === 'cord' &&
        [from, to]
          .filter(({ type }) => type === 'electric.outlet')
          .map((outlet) => <Plug key={outlet.id} outlet={outlet} runtime={runtime} />)}
    </>
  );
}

/** Clavija puesta en su enchufe. */
function Plug({ outlet, runtime }: { outlet: EntityRecord; runtime: GameRuntime }) {
  const radius = Math.min(outlet.params.width!, outlet.params.depth!) * 0.28;
  return (
    <FollowPiece id={outlet.id} runtime={runtime}>
      <mesh position={[0, outlet.params.height! * 0.2 + radius * 0.5, 0]} castShadow>
        <cylinderGeometry args={[radius * 0.7, radius, radius, 20]} />
        <meshStandardMaterial color={COLORS.cord} roughness={0.6} />
      </mesh>
    </FollowPiece>
  );
}
