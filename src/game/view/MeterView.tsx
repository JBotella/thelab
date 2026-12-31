import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  CanvasTexture,
  SRGBColorSpace,
  Vector3,
  type BufferGeometry,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
} from 'three';
import type { Vec3 } from '@/core/math';
import { drawMeter } from '@/engine/rendering/meterScreen';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { MeterReading } from '@/systems/thermal/Thermometer';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { isExploring, useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';
import { BackScreen } from './BackScreen';
import { FollowPiece } from './FollowPiece';

/** Píxeles de alto de una pantalla. */
const RESOLUTION = 160;
const INTERVAL = 0.2;

function Display({
  width,
  height,
  read,
  back,
}: {
  /** Donde se repite por detrás, desde la de delante. */
  back?: Vec3 | undefined;
  width: number;
  height: number;
  read: () => MeterReading | null;
}) {
  const ratio = width / height;
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.height = RESOLUTION;
    canvas.width = Math.round(RESOLUTION * Math.min(4, Math.max(0.5, ratio)));
    drawMeter(canvas, null);
    const created = new CanvasTexture(canvas);
    created.colorSpace = SRGBColorSpace;
    return created;
  }, [ratio]);
  useEffect(() => () => texture.dispose(), [texture]);
  const ref = useRef<Mesh<BufferGeometry, MeshBasicMaterial>>(null);
  const wait = useRef(0);
  const drawn = useRef<MeterReading | null>(null);
  useFrame((_, delta) => {
    wait.current += delta;
    if (wait.current < INTERVAL) return;
    wait.current = 0;
    const reading = read();
    const image = ref.current?.material.map;
    if (!image || reading === drawn.current) return;
    drawn.current = reading;
    drawMeter(image.image as HTMLCanvasElement, reading);
    image.needsUpdate = true;
  });
  return (
    <>
      <mesh ref={ref}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      {back && <BackScreen {...{ position: back, width, height, texture }} />}
    </>
  );
}

const ahead = new Vector3();
const right = new Vector3();

/** El termómetro que se lleva en la mano, apuntando a donde se mira, y el punto rojo que deja. */
function Carried({ runtime }: { runtime: GameRuntime }) {
  const type = useSessionStore((state) => state.meter);
  const model = useMemo(() => {
    if (!type) return null;
    const { meter, params } = getPart(type);
    return meter!(Object.fromEntries(params.map((spec) => [spec.key, spec.default])));
  }, [type]);
  const hand = useRef<Group>(null);
  const dot = useRef<Mesh>(null);
  useFrame(({ camera }) => {
    const session = useSessionStore.getState();
    const isAiming = model !== null && isExploring(session) && !session.dash;
    if (hand.current) hand.current.visible = isAiming;
    if (!isAiming) {
      runtime.aimMeter(null);
      if (dot.current) dot.current.visible = false;
      return;
    }
    camera.getWorldDirection(ahead);
    runtime.aimMeter(model, camera.position.toArray(), ahead.toArray());
    right.crossVectors(ahead, camera.up).normalize();
    if (hand.current) {
      hand.current.position
        .copy(camera.position)
        .addScaledVector(ahead, 0.5)
        .addScaledVector(right, 0.22);
      hand.current.position.y -= 0.17;
      hand.current.quaternion.copy(camera.quaternion);
    }
    const point = runtime.handMeter?.point;
    if (!dot.current) return;
    dot.current.visible = model.kind === 'infrared' && Boolean(point);
    if (!point) return;
    dot.current.position.set(...point).addScaledVector(ahead, -0.004);
    // Del mismo tamaño a la vista, esté cerca o lejos.
    dot.current.scale.setScalar(
      0.0025 * Math.max(1, camera.position.distanceTo(dot.current.position)),
    );
  });
  if (!model) return null;
  const body = <meshStandardMaterial color="#ff7a1a" roughness={0.45} />;
  const dark = <meshStandardMaterial color="#22282b" roughness={0.5} />;
  return (
    <>
      <group ref={hand}>
        {model.kind === 'infrared' ? (
          <>
            <mesh position={[0, 0, -0.04]}>
              <boxGeometry args={[0.05, 0.05, 0.14]} />
              {body}
            </mesh>
            <mesh position={[0, -0.06, 0]} rotation={[0.25, 0, 0]}>
              <boxGeometry args={[0.035, 0.1, 0.04]} />
              {dark}
            </mesh>
            <mesh position={[0, 0, -0.115]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.018, 0.018, 0.02, 20]} />
              {dark}
            </mesh>
          </>
        ) : (
          <>
            <mesh position={[0, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.016, 0.02, 0.1, 20]} />
              {body}
            </mesh>
            <mesh position={[0, 0, -0.14]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.003, 0.003, 0.2, 10]} />
              <meshStandardMaterial color="#c9ced1" roughness={0.3} metalness={0.8} />
            </mesh>
          </>
        )}
        <group position={[0, 0.045, 0.032]}>
          <mesh position={[0, 0, -0.004]}>
            <boxGeometry args={[0.092, 0.056, 0.006]} />
            {dark}
          </mesh>
          <Display width={0.084} height={0.048} read={() => runtime.handMeter} />
        </group>
      </group>
      <mesh ref={dot} visible={false}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshBasicMaterial color="#ff2a1f" toneMapped={false} />
      </mesh>
    </>
  );
}

/** Pantallas de los termómetros, y el que se lleva en la mano. */
export function MeterView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const meters = useMemo(
    () => Object.values(entities).filter(({ type }) => getPart(type).meter),
    [entities],
  );
  const screenOf = ({ type, params }: EntityRecord) => getPart(type).meter!(params).screen;
  return (
    <>
      {meters.map((entity) => {
        const { position, width, height, both } = screenOf(entity);
        return (
          <FollowPiece key={entity.id} id={entity.id} runtime={runtime}>
            <group position={position}>
              <Display
                width={width}
                height={height}
                read={() => runtime.meterOf(entity.id)}
                back={both && [0, 0, 2 * position[2]]}
              />
            </group>
          </FollowPiece>
        );
      })}
      <Carried runtime={runtime} />
    </>
  );
}
