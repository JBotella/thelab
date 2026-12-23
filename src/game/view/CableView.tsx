import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type Ref } from 'react';
import { Vector3, type BufferGeometry, type Mesh, type MeshStandardMaterial } from 'three';
import { clamp, rotate, subtract, type Transform } from '@/core/math';
import { createCable, threadCable } from '@/engine/rendering/cableGeometry';
import { HangingCable, type CablePlug } from '@/engine/rendering/HangingCable';
import type { ConnectionRecord, LineKind } from '@/entities/connections';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { toWorld } from '@/systems/electricity/terminals';
import { lineEnd, type LineEnd } from '@/systems/network/lines';
import { FollowPiece } from './FollowPiece';

const COLORS = {
  plus: '#c8392f',
  minus: '#24282b',
  neutral: '#d99a2b',
  cord: '#31373b',
  hose: '#b5651d',
  burnt: '#0c0b0a',
  sleeve: '#1b1e20',
} as const;
/** A/mm² a partir de los que el cable empieza a ponerse al rojo, y con los que lo está del todo. */
const WARM = 12;
const GLOWING = 60;

function colorOf({ kind, terminals }: ConnectionRecord): string {
  if (kind === 'cord') return COLORS.cord;
  if (kind === 'hose') return COLORS.hose;
  if (terminals?.some((id) => id.endsWith('+'))) return COLORS.plus;
  return terminals?.some((id) => id.endsWith('-')) ? COLORS.minus : COLORS.neutral;
}

/** Parte del borne que ocupa cada cable. */
const THICKNESS: Readonly<Record<LineKind, number>> = { wire: 0.4, cord: 0.75, hose: 0.7, pipe: 1 };

/** Veces la distancia entre sus bocas: una manguera se corta más justa que un cable. */
const HOSE_SLACK = 1.06;

/** Largo del manguito de goma que protege cada punta, en radios del cable. */
const SLEEVE = 7;
const UP = new Vector3(0, 1, 0);
const along = new Vector3();

/** s */
const RECHECK = 1;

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
  const cable = useRef<{ shape: HangingCable; radius: number; melted: boolean } | null>(null);
  const wait = useRef(0);
  const sleeveA = useRef<Mesh>(null);
  const sleeveB = useRef<Mesh>(null);
  const ends = useMemo(() => {
    const [start, end] = link.terminals ?? ['', ''];
    return [lineEnd(link, from, start), lineEnd(link, to, end)] as const;
  }, [link, from, to]);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    const [poseA, poseB] = [runtime.poseOf(from.id), runtime.poseOf(to.id)];
    const [a, b] = ends;
    if (!mesh || !poseA || !poseB || !a || !b) return;
    const amperes = link.kind === 'hose' ? 0 : runtime.cableCurrent(link);
    const melted = amperes === null;
    const density = (amperes ?? 0) / (link.params.section ?? 1);
    mesh.material.emissiveIntensity = 2 * clamp((density - WARM) / (GLOWING - WARM), 0, 1);

    mesh.material.color.set(melted ? COLORS.burnt : colorOf(link));
    const radius = Math.min(a.size, b.size) * THICKNESS[link.kind as LineKind];
    if (cable.current?.radius !== radius) {
      cable.current = {
        shape: new HangingCable(radius, link.kind === 'hose' ? HOSE_SLACK : undefined),
        radius,
        melted,
      };
    }
    // Sin saber qué hay alrededor, atravesaría la mesa.
    if (runtime.stale) return;
    const { shape } = cable.current;
    // De vez en cuando se mira si han movido aquello en lo que se apoya.
    wait.current += delta;
    if (wait.current > RECHECK) {
      wait.current = Math.random() * 0.2;
      shape.wake();
    }
    const plug = (pose: Transform, { point, direction }: LineEnd): CablePlug => ({
      point: toWorld(pose, point),
      direction: rotate(pose.rotation, direction),
    });
    const moved = shape.update(plug(poseA, a), plug(poseB, b), (point, reach) =>
      runtime.surfacesNear(point, reach),
    );
    if (!moved && cable.current.melted === melted) return;
    cable.current.melted = melted;
    threadCable(geometry, shape.points, radius, melted);
    for (const [i, sleeve] of [sleeveA.current, sleeveB.current].entries()) {
      if (!sleeve) continue;
      const [end, next] = i === 0 ? shape.points : [shape.points.at(-1)!, shape.points.at(-2)!];
      along.set(...subtract(next!, end!)).normalize();
      sleeve.position.set(...end!).addScaledVector(along, (radius * SLEEVE) / 2);
      sleeve.quaternion.setFromUnitVectors(UP, along);
      sleeve.scale.set(radius, radius * SLEEVE, radius);
    }
  });

  return (
    <>
      <mesh ref={meshRef} geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial roughness={0.45} emissive="#ff3b12" emissiveIntensity={0} />
      </mesh>
      {link.kind !== 'hose' && (
        <>
          <Sleeve ref={sleeveA} />
          <Sleeve ref={sleeveB} />
        </>
      )}
      {link.kind === 'cord' &&
        [from, to]
          .filter(({ type }) => type === 'electric.outlet')
          .map((outlet) => <Plug key={outlet.id} outlet={outlet} runtime={runtime} />)}
    </>
  );
}

/** Manguito de la punta. Su sitio y su tamaño los pone el cable. */
const Sleeve = ({ ref }: { ref: Ref<Mesh> }) => (
  <mesh ref={ref} castShadow>
    <cylinderGeometry args={[1.25, 1.7, 1, 12]} />
    <meshStandardMaterial color={COLORS.sleeve} roughness={0.75} />
  </mesh>
);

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
