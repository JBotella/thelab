import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  CanvasTexture,
  SRGBColorSpace,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
} from 'three';
import { sound } from '@/engine/audio/SoundEngine';
import type { ApparatusModel } from '@/entities/apparatus';
import { CATHODES, ISOTOPES, SHIELDS } from '@/entities/quantum/data';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { CloudChamber, DoubleSlit, FADES, Geiger, Photocell } from '@/systems/apparatus/quantum';
import { lightColor } from '@/systems/quantum/particles';
import { FollowPiece } from './FollowPiece';

type Of<K extends ApparatusModel['kind']> = Extract<ApparatusModel, { kind: K }>;
interface Shown<K extends ApparatusModel['kind']> {
  readonly entity: EntityRecord;
  readonly model: Of<K>;
  readonly runtime: GameRuntime;
}

function useDrawing(wide: number, tall: number) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [wide, tall];
    const created = new CanvasTexture(canvas);
    created.colorSpace = SRGBColorSpace;
    return created;
  }, [wide, tall]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

const RAY_COLORS = { alpha: '#e0442e', beta: '#2f86d6', gamma: '#8a4fd0' } as const;

/** El sello de la cápsula: su color dice qué rayos suelta. */
function Capsule({ model: { radius: r, isotope } }: Shown<'source'>) {
  return (
    <mesh position={[0, r * 1.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[r * 0.72, 28]} />
      <meshStandardMaterial
        color={RAY_COLORS[ISOTOPES[isotope]!.ray]}
        emissive={RAY_COLORS[ISOTOPES[isotope]!.ray]}
        emissiveIntensity={0.35}
        roughness={0.4}
      />
    </mesh>
  );
}

/** m a los que el clic del contador se oye a la mitad, y clics por imagen, como mucho. */
const HEARD = 2.5;
const MOST_CLICKS = 3;

/** El contador hace clic, y se enciende su piloto. */
function Clicks({ entity, runtime }: Shown<'geiger'>) {
  const lamp = useRef<Mesh>(null);
  const counted = useRef<number | null>(null);
  const h = entity.params.height!;
  useFrame(({ camera }) => {
    const geiger = runtime.apparatusOf(entity.id);
    if (!(geiger instanceof Geiger)) return;
    const fresh = geiger.total - (counted.current ?? geiger.total);
    counted.current = geiger.total;
    if (lamp.current)
      (lamp.current.material as MeshBasicMaterial).color.set(fresh > 0 ? '#ff5a3c' : '#4a1c14');
    if (fresh <= 0) return;
    const [x, y, z] = runtime.poseOf(entity.id)?.position ?? entity.transform.position;
    const away = Math.hypot(camera.position.x - x, camera.position.y - y, camera.position.z - z);
    const level = 1 / (1 + (away / HEARD) ** 2);
    if (level < 0.03) return;
    for (let i = 0; i < Math.min(fresh, MOST_CLICKS); i++) sound.click(level);
  });
  return (
    <mesh ref={lamp} position={[h * 0.58, h * -0.28, h * 0.185]}>
      <circleGeometry args={[h * 0.025, 16]} />
      <meshBasicMaterial color="#4a1c14" toneMapped={false} />
    </mesh>
  );
}

function Sheet({ model: { height: h, thick, material } }: Shown<'shield'>) {
  return (
    <mesh position={[0, h * 0.09, 0]} castShadow>
      <boxGeometry args={[thick * 1.04, h * 0.822, h * 0.742]} />
      <meshStandardMaterial
        color={SHIELDS[material]!.color}
        metalness={material === 0 ? 0 : 0.7}
        roughness={material === 0 ? 0.9 : 0.4}
      />
    </mesh>
  );
}

/** El fondo negro de la cámara, con sus rastros. */
function Fog({ entity, model: { side, face }, runtime }: Shown<'cloud'>) {
  const texture = useDrawing(512, 512);
  const mesh = useRef<Mesh>(null);
  useFrame(() => {
    const cloud = runtime.apparatusOf(entity.id);
    if (!mesh.current || !(cloud instanceof CloudChamber)) return;
    const { map } = mesh.current.material as MeshBasicMaterial;
    const canvas = map!.image as HTMLCanvasElement;
    const context = canvas.getContext('2d')!;
    const size = canvas.width;
    context.fillStyle = '#07090c';
    context.fillRect(0, 0, size, size);
    context.lineCap = context.lineJoin = 'round';
    for (const { ray, points, born } of cloud.tracks) {
      const old = (cloud.time - born) / FADES;
      // La estela cae y se ensancha mientras se borra.
      const fade = Math.min(1, old * 12) * (1 - old) ** 1.3;
      const wide = { alpha: 7, beta: 1.6, gamma: 1.6, muon: 2.6 }[ray] * (1 + old * 1.4);
      for (const [spread, strength] of [
        [2.4, 0.22],
        [1, 0.8],
      ] as const) {
        context.strokeStyle = `rgba(226, 238, 246, ${fade * strength})`;
        context.lineWidth = wide * spread;
        context.beginPath();
        for (const [x, y] of points) context.lineTo(x * size, y * size);
        context.stroke();
      }
    }
    map!.needsUpdate = true;
  });
  return (
    <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} position={[0, face, 0]}>
      <planeGeometry args={[side, side]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}

const [DOTS_WIDE, DOTS_TALL] = [640, 440];

/** La pantalla en la que cada fotón deja un punto, y el rayo hasta las rendijas. */
function Arrivals({ entity, model, runtime }: Shown<'slits'>) {
  const { width: w, wave } = model;
  const texture = useDrawing(DOTS_WIDE, DOTS_TALL);
  const mesh = useRef<Mesh>(null);
  const beam = useRef<Group>(null);
  const drawn = useRef(-1);
  const color = lightColor(wave);
  useFrame(() => {
    const slits = runtime.apparatusOf(entity.id);
    if (!mesh.current || !(slits instanceof DoubleSlit)) return;
    const { count, dots } = slits;
    if (count === drawn.current) return;
    const { map } = mesh.current.material as MeshBasicMaterial;
    const context = (map!.image as HTMLCanvasElement).getContext('2d')!;
    const isNew = count < drawn.current || drawn.current < 0;
    if (isNew) {
      context.fillStyle = '#050608';
      context.fillRect(0, 0, DOTS_WIDE, DOTS_TALL);
    }
    const most = dots.length / 2;
    context.fillStyle = color;
    // Los puntos se quedan: solo se pintan los nuevos.
    for (let i = Math.max(isNew ? 0 : drawn.current, count - most); i < count; i++) {
      const k = (i % most) * 2;
      context.globalAlpha = 0.75;
      context.fillRect(
        ((dots[k]! + 1) / 2) * DOTS_WIDE - 1,
        ((dots[k + 1]! + 1) / 2) * DOTS_TALL - 1,
        2.4,
        2.4,
      );
    }
    context.globalAlpha = 1;
    drawn.current = count;
    map!.needsUpdate = true;
  });
  useFrame(() => {
    const slits = runtime.apparatusOf(entity.id);
    if (beam.current) beam.current.visible = slits instanceof DoubleSlit && slits.count > 0;
  });
  return (
    <>
      <mesh ref={mesh} position={[w * 0.27, w * 0.045, w * -0.069]}>
        <planeGeometry args={[w * 0.42, w * 0.25]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[w * -0.1465, w * -0.02, side * w * 0.012]}
          rotation={[0, -Math.PI / 2, 0]}
        >
          <planeGeometry args={[w * 0.005, w * 0.06]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
      ))}
      <group ref={beam} visible={false}>
        <mesh position={[w * -0.213, w * -0.02, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[w * 0.004, w * 0.004, w * 0.134, 10]} />
          <meshBasicMaterial color={color} transparent opacity={0.6} toneMapped={false} />
        </mesh>
      </group>
    </>
  );
}

const ELECTRONS = 12;

/** La ampolla, con su placa de metal, la luz que le llega y los electrones que saltan. */
function Bulb({ entity, model: { width: w, metal, light }, runtime }: Shown<'photocell'>) {
  const beam = useRef<Mesh>(null);
  const electrons = useRef<Group>(null);
  useFrame(({ clock }) => {
    const cell = runtime.apparatusOf(entity.id);
    if (!(cell instanceof Photocell)) return;
    if (beam.current) {
      const material = beam.current.material as MeshBasicMaterial;
      material.color.set(lightColor(cell.wave));
      material.opacity = 0.08 + light * 0.45;
    }
    if (!electrons.current) return;
    const count = cell.current > 0 ? Math.max(1, Math.round(ELECTRONS * light)) : 0;
    // Con más energía van más deprisa.
    const pace = 0.35 + Math.sqrt(Math.max(0, cell.spare)) * 0.9;
    for (const [i, electron] of electrons.current.children.entries()) {
      electron.visible = i < count;
      const share = (clock.elapsedTime * pace + i * 0.618) % 1;
      electron.position.set(
        w * (0.03 + 0.28 * share),
        w * (0.03 + 0.07 * Math.sin(i * 2.4)),
        w * 0.06 * Math.cos(i * 3.1),
      );
    }
  });
  return (
    <>
      <mesh position={[w * 0.17, w * 0.03, 0]} scale={[1.45, 1, 0.9]}>
        <sphereGeometry args={[w * 0.17, 32, 20]} />
        <meshStandardMaterial
          color="#dceef5"
          transparent
          opacity={0.2}
          roughness={0.05}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[w * 0.02, w * 0.03, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[w * 0.1, w * 0.1, w * 0.012, 28]} />
        <meshStandardMaterial color={CATHODES[metal]!.color} metalness={0.85} roughness={0.3} />
      </mesh>
      <mesh position={[w * 0.33, w * 0.03, 0]} rotation={[0, 0, Math.PI / 2]}>
        <torusGeometry args={[w * 0.05, w * 0.006, 10, 28]} />
        <meshStandardMaterial color="#b9c0c5" metalness={0.8} roughness={0.3} />
      </mesh>
      {[0.02, 0.33].map((x) => (
        <mesh key={x} position={[w * x, w * -0.13, 0]}>
          <cylinderGeometry args={[w * 0.006, w * 0.006, w * 0.18, 8]} />
          <meshStandardMaterial color="#8b9399" metalness={0.8} roughness={0.35} />
        </mesh>
      ))}
      <mesh ref={beam} position={[w * -0.125, w * 0.026, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[w * 0.09, w * 0.045, w * 0.28, 24, 1, true]} />
        <meshBasicMaterial transparent opacity={0.3} depthWrite={false} toneMapped={false} />
      </mesh>
      <group ref={electrons}>
        {Array.from({ length: ELECTRONS }, (_, i) => (
          <mesh key={i} visible={false}>
            <sphereGeometry args={[w * 0.009, 10, 8]} />
            <meshBasicMaterial color="#37a7ff" toneMapped={false} />
          </mesh>
        ))}
      </group>
    </>
  );
}

/** Lo que se ve, y lo que hace clic, en los aparatos de física moderna. */
export function QuantumView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const shown = useMemo(
    () => Object.values(entities).filter(({ type }) => getPart(type).category === 'quantum'),
    [entities],
  );
  return shown.map((entity) => {
    const model = getPart(entity.type).apparatus?.(entity.params);
    return (
      <FollowPiece key={entity.id} id={entity.id} runtime={runtime}>
        {model?.kind === 'source' && <Capsule {...{ entity, model, runtime }} />}
        {model?.kind === 'geiger' && <Clicks {...{ entity, model, runtime }} />}
        {model?.kind === 'shield' && <Sheet {...{ entity, model, runtime }} />}
        {model?.kind === 'cloud' && <Fog {...{ entity, model, runtime }} />}
        {model?.kind === 'slits' && <Arrivals {...{ entity, model, runtime }} />}
        {model?.kind === 'photocell' && <Bulb {...{ entity, model, runtime }} />}
      </FollowPiece>
    );
  });
}
