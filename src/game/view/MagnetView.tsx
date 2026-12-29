import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  CanvasTexture,
  SRGBColorSpace,
  type BufferGeometry,
  type Group,
  type Mesh,
  type MeshStandardMaterial,
} from 'three';
import { compose, IDENTITY, invert, rotate, type Vec3 } from '@/core/math';
import { drawCompassCard, drawFilings } from '@/engine/rendering/filings';
import type { ApparatusModel } from '@/entities/apparatus';
import type { MagnetModel } from '@/entities/magnets';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { Compass } from '@/systems/apparatus/magnetic';
import { FollowPiece } from './FollowPiece';

const NORTH = '#c3271b';
const SOUTH = '#2566b8';

function useCanvas(width: number, height: number, draw: (canvas: HTMLCanvasElement) => void) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [width, height];
    draw(canvas);
    const created = new CanvasTexture(canvas);
    created.colorSpace = SRGBColorSpace;
    created.anisotropy = 4;
    return created;
  }, [width, height, draw]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

/** El norte de rojo y el sur de azul, como en los del colegio. */
function Paint({ model: { length, radius } }: { model: MagnetModel }) {
  return [1, -1].map((side) => (
    <mesh
      key={side}
      position={[(side * length) / 4, 0, 0]}
      rotation={[0, 0, Math.PI / 2]}
      castShadow
    >
      <cylinderGeometry args={[radius * 1.012, radius * 1.012, length / 2 + 0.0008, 28]} />
      <meshStandardMaterial color={side > 0 ? NORTH : SOUTH} roughness={0.4} />
    </mesh>
  ));
}

function CompassFace({
  entity: { id },
  model: { radius, face },
  runtime,
}: {
  entity: EntityRecord;
  model: Extract<ApparatusModel, { kind: 'compass' }>;
  runtime: GameRuntime;
}) {
  const card = useCanvas(256, 256, drawCompassCard);
  const needle = useRef<Group>(null);
  useFrame(() => {
    const compass = runtime.apparatusOf(id);
    if (needle.current && compass instanceof Compass) needle.current.rotation.y = -compass.angle;
  });
  return (
    <group position={[0, face, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0006, 0]}>
        <circleGeometry args={[radius * 0.93, 40]} />
        <meshStandardMaterial map={card} roughness={0.8} />
      </mesh>
      <group ref={needle} position={[0, radius * 0.07, 0]}>
        {[-1, 1].map((side) => (
          <mesh
            key={side}
            position={[0, 0, side * radius * 0.36]}
            rotation={[side < 0 ? -Math.PI / 2 : Math.PI / 2, 0, 0]}
            scale={[1, 1, 0.25]}
          >
            <coneGeometry args={[radius * 0.1, radius * 0.72, 4]} />
            <meshStandardMaterial color={side < 0 ? NORTH : '#dfe3e6'} metalness={0.3} />
          </mesh>
        ))}
        <mesh>
          <cylinderGeometry args={[radius * 0.06, radius * 0.06, radius * 0.08, 16]} />
          <meshStandardMaterial color="#b59a4c" metalness={0.8} roughness={0.3} />
        </mesh>
      </group>
    </group>
  );
}

const blank = () => undefined;
/** s entre dos dibujos de las limaduras, mientras algo se mueve. */
const REDRAW = 0.12;

function FilingsTray({
  entity,
  model: { width, depth, face },
  runtime,
}: {
  entity: EntityRecord;
  model: Extract<ApparatusModel, { kind: 'filings' }>;
  runtime: GameRuntime;
}) {
  const wide = 1024;
  const texture = useCanvas(wide, Math.round((wide * depth) / width), blank);
  const mesh = useRef<Mesh<BufferGeometry, MeshStandardMaterial>>(null);
  const drawn = useRef('');
  const waited = useRef(0);
  useFrame((_, delta) => {
    waited.current += delta;
    const image = mesh.current?.material.map;
    if (waited.current < REDRAW || !image) return;
    waited.current = 0;
    const pose = runtime.poseOf(entity.id) ?? entity.transform;
    const key = `${runtime.magnetism} ${pose.position.map((v) => v.toFixed(3))} ${pose.rotation.map((v) => v.toFixed(2))}`;
    if (key === drawn.current) return;
    drawn.current = key;
    const back = invert(pose.rotation);
    drawFilings(image.image as HTMLCanvasElement, width, depth, (x, z): Vec3 => {
      const at = compose(pose, { position: [x, face, z], rotation: IDENTITY }).position;
      return rotate(back, runtime.fieldAt(at));
    });
    image.needsUpdate = true;
  });
  return (
    <mesh ref={mesh} position={[0, face, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[width, depth]} />
      <meshStandardMaterial map={texture} roughness={0.9} />
    </mesh>
  );
}

/** La bobina de un rotor, que gira con lo que lleva en el eje. */
function Winding({
  entity: { id, params },
  runtime,
}: {
  entity: EntityRecord;
  runtime: GameRuntime;
}) {
  const group = useRef<Group>(null);
  const [r, h] = [params.radius!, params.height!];
  useFrame((_, delta) => {
    // Más deprisa que media vuelta por fotograma parecería que va hacia atrás.
    const turn = Math.max(-1.9, Math.min(1.9, runtime.outputSpin(id) * delta));
    if (group.current && runtime.phase !== 'paused') group.current.rotation.y += turn;
  });
  const thick = r * 0.2;
  return (
    <group ref={group} position={[0, h * 0.03, 0]}>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * r * 0.82, 0, 0]} castShadow>
          <boxGeometry args={[thick, h * 0.7, thick * 1.6]} />
          <meshStandardMaterial color="#c9713f" metalness={0.7} roughness={0.35} />
        </mesh>
      ))}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[0, side * h * 0.33, 0]} castShadow>
          <boxGeometry args={[r * 1.64, thick, thick * 1.6]} />
          <meshStandardMaterial color="#c9713f" metalness={0.7} roughness={0.35} />
        </mesh>
      ))}
      <mesh>
        <cylinderGeometry args={[r * 0.12, r * 0.12, h * 0.86, 14]} />
        <meshStandardMaterial color="#c9ced2" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[0, h * -0.38, 0]}>
        <cylinderGeometry args={[r * 0.24, r * 0.24, h * 0.06, 14]} />
        <meshStandardMaterial color="#d9a441" metalness={0.8} roughness={0.3} />
      </mesh>
    </group>
  );
}

/** Lo que se ve de los imanes además de su forma: polos, agujas, limaduras y bobinas que giran. */
export function MagnetView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  return Object.values(entities).map((entity) => {
    const { magnet, apparatus } = getPart(entity.type);
    const model = apparatus?.(entity.params);
    const content =
      (magnet && <Paint model={magnet(entity.params)} />) ||
      (model?.kind === 'compass' && <CompassFace {...{ entity, model, runtime }} />) ||
      (model?.kind === 'filings' && <FilingsTray {...{ entity, model, runtime }} />) ||
      (entity.type === 'magnet.rotor' && <Winding {...{ entity, runtime }} />);
    return (
      content && (
        <FollowPiece key={entity.id} id={entity.id} runtime={runtime}>
          {content}
        </FollowPiece>
      )
    );
  });
}
