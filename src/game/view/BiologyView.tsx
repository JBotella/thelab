import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  CanvasTexture,
  Color,
  SRGBColorSpace,
  type Group,
  type Mesh,
  type MeshStandardMaterial,
} from 'three';
import { drawSpecimen } from '@/engine/rendering/specimens';
import type { ApparatusModel } from '@/entities/apparatus';
import { SPECIES } from '@/entities/biology/data';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { Dish, Microscope, Plant, Waterweed } from '@/systems/apparatus/biology';
import { FollowPiece } from './FollowPiece';

type Of<K extends ApparatusModel['kind']> = Extract<ApparatusModel, { kind: K }>;
interface Shown<K extends ApparatusModel['kind']> {
  readonly entity: EntityRecord;
  readonly model: Of<K>;
  readonly runtime: GameRuntime;
}

function useDrawing(size: number) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const created = new CanvasTexture(canvas);
    created.colorSpace = SRGBColorSpace;
    created.anisotropy = 4;
    return created;
  }, [size]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

/** s entre dos dibujos de la preparación, si se mueve, y m a los que ya no se distingue. */
const REDRAW = 1 / 15;
const FAR = 9;

/** La pantalla redonda del microscopio. */
function Eyepiece({ entity, model: { height: h, sample }, runtime }: Shown<'microscope'>) {
  const texture = useDrawing(640);
  const mesh = useRef<Mesh>(null);
  const drawn = useRef({ field: 0, sample: '', time: -1 });
  useFrame(({ camera }) => {
    const microscope = runtime.apparatusOf(entity.id);
    if (!mesh.current || !(microscope instanceof Microscope)) return;
    const { field, time } = microscope;
    const last = drawn.current;
    const isNew = last.field !== field || last.sample !== sample;
    const [x, y, z] = runtime.poseOf(entity.id)?.position ?? entity.transform.position;
    const away = Math.hypot(camera.position.x - x, camera.position.y - y, camera.position.z - z);
    // Una cebolla no se mueve: se dibuja una vez.
    const isAlive = sample !== 'onion' && sample !== 'blood' && away < FAR;
    if (!isNew && !(isAlive && Math.abs(time - last.time) > REDRAW)) return;
    drawn.current = { field, sample, time };
    const { map } = mesh.current.material as MeshStandardMaterial;
    drawSpecimen(map!.image as HTMLCanvasElement, sample, field, time);
    map!.needsUpdate = true;
  });
  return (
    <mesh ref={mesh} position={[h * 0.42, h * 0.1, h * -0.0385]}>
      <circleGeometry args={[h * 0.37, 56]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}

const COLONIES = 46;

/** El cultivo: colonias que salen, crecen y acaban por cubrir la placa. */
function Colonies({ entity, model: { radius: r, antibiotic }, runtime }: Shown<'dish'>) {
  const texture = useDrawing(384);
  const mesh = useRef<Mesh>(null);
  const drawn = useRef(-1);
  useFrame(() => {
    const dish = runtime.apparatusOf(entity.id);
    if (!mesh.current || !(dish instanceof Dish)) return;
    // Hasta unos cien mil por colonia no se ve nada.
    const seen = Math.max(0, Math.min(1, (Math.log10(dish.count) - 5) / 4.3));
    const mark = seen + (antibiotic ? 10 : 0);
    if (Math.abs(mark - drawn.current) < 0.008) return;
    drawn.current = mark;
    const { map } = mesh.current.material as MeshStandardMaterial;
    const canvas = map!.image as HTMLCanvasElement;
    const context = canvas.getContext('2d')!;
    const size = canvas.width;
    context.fillStyle = '#e6c98c';
    context.fillRect(0, 0, size, size);
    context.fillStyle = '#fbf6e4';
    context.strokeStyle = 'rgba(150, 125, 80, 0.45)';
    for (let i = 0; i < COLONIES; i++) {
      const angle = i * 2.39996;
      const away = Math.sqrt((i + 0.5) / COLONIES) * size * 0.46;
      // Cerca de la pastilla no crece nada.
      if (antibiotic && away < size * 0.2) continue;
      const wide = seen * size * (0.05 + 0.045 * ((i * 0.618) % 1));
      if (wide < 0.6) continue;
      context.beginPath();
      context.arc(size / 2 + Math.cos(angle) * away, size / 2 + Math.sin(angle) * away, wide, 0, 7);
      context.fill();
      context.stroke();
    }
    if (antibiotic) {
      context.fillStyle = '#ffffff';
      context.strokeStyle = '#7b8a93';
      context.beginPath();
      context.arc(size / 2, size / 2, size * 0.055, 0, 7);
      context.fill();
      context.stroke();
    }
    map!.needsUpdate = true;
  });
  return (
    <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} position={[0, r * 0.1, 0]}>
      <circleGeometry args={[r * 0.96, 48]} />
      <meshStandardMaterial map={texture} roughness={0.35} />
    </mesh>
  );
}

const PIECES = 14;
const green = new Color();
const PALE = new Color('#e3dd9a');
const DEAD = new Color('#8a6b3d');

/** La planta: su tallo, que se tuerce hacia la luz, sus hojas y su flor. */
function Sprout({ entity, model: { species, sideways, radius: r }, runtime }: Shown<'plant'>) {
  const { tall, leaves, leaf, color, flower } = SPECIES[species]!;
  const stem = useRef<Group>(null);
  const foliage = useRef<Group>(null);
  const bloom = useRef<Group>(null);
  // De la maceta a escala: una de 9 cm de radio.
  const scale = r / 0.09;
  useFrame(({ clock }) => {
    const plant = runtime.apparatusOf(entity.id);
    if (!stem.current || !foliage.current || !(plant instanceof Plant)) return;
    const { height, green: health, thick, grown, alive } = plant.growth;
    const high = height * scale;
    const isUp = high > 0.001;
    stem.current.visible = foliage.current.visible = isUp;
    if (bloom.current) bloom.current.visible = isUp && grown > 0.82;
    if (!isUp) return;
    if (alive) green.set(PALE).lerp(DEAD, 0).lerp(new Color(color), health);
    else green.copy(DEAD);
    const sway = Math.sin(clock.elapsedTime * 0.9) * 0.015;
    const bend = (sideways ? 0.75 : 0) + sway + (alive ? 0 : 1.1);
    /** Punto del tallo a esa parte de su largo, y hacia dónde va. */
    const at = (share: number) => {
      const angle = bend * share;
      const turn = bend === 0 ? 1e-6 : bend;
      return {
        x: (high * (1 - Math.cos(turn * share))) / turn,
        y: r * 0.6 + (high * Math.sin(turn * share)) / turn,
        angle,
      };
    };
    const wide = (0.0022 + 0.006 * grown * (tall > 1 ? 1.6 : 1)) * thick * scale;
    for (const [i, piece] of stem.current.children.entries()) {
      const { x, y, angle } = at((i + 0.5) / PIECES);
      piece.position.set(x, y, 0);
      piece.rotation.z = -angle;
      const slim = wide * (1 - 0.45 * (i / PIECES));
      piece.scale.set(slim, (high / PIECES) * 1.15, slim);
      ((piece as Mesh).material as MeshStandardMaterial).color.copy(green);
    }
    for (const [i, blade] of foliage.current.children.entries()) {
      const share = (Math.floor(i / 2) + 1) / leaves;
      const open = Math.max(0, Math.min(1, (0.12 + grown) * leaves * 1.1 - Math.floor(i / 2)));
      const { x, y } = at(Math.min(1, share));
      blade.visible = open > 0.02;
      blade.position.set(x, y, 0);
      blade.rotation.set(0, (i % 2) * Math.PI + Math.floor(i / 2) * 1.57, 0);
      const size = leaf * tall * scale * open * (0.35 + 0.65 * grown) * (1.15 - share * 0.5);
      blade.scale.setScalar(Math.max(0.0005, size));
      const mesh = blade.children[0] as Mesh;
      mesh.rotation.z = alive ? 0.35 : -0.9;
      (mesh.material as MeshStandardMaterial).color.copy(green);
    }
    if (bloom.current) {
      const { x, y } = at(1);
      bloom.current.position.set(x, y, 0);
      bloom.current.rotation.z = -bend * 0.8;
      bloom.current.scale.setScalar(
        Math.min(1, (grown - 0.82) / 0.12) * scale * (0.03 + tall * 0.045),
      );
    }
  });
  return (
    <>
      <mesh position={[0, r * 0.585, 0]} receiveShadow>
        <cylinderGeometry args={[r * 0.91, r * 0.91, r * 0.02, 28]} />
        <meshStandardMaterial color="#4a3222" roughness={1} />
      </mesh>
      <group ref={stem} visible={false}>
        {Array.from({ length: PIECES }, (_, i) => (
          <mesh key={i} castShadow>
            <cylinderGeometry args={[1, 1, 1, 8]} />
            <meshStandardMaterial roughness={0.7} />
          </mesh>
        ))}
      </group>
      <group ref={foliage} visible={false}>
        {Array.from({ length: leaves * 2 }, (_, i) => (
          <group key={i}>
            <mesh
              position={[0.5, 0.1, 0]}
              scale={[0.5, 0.05, leaf > 0.25 ? 0.05 : 0.27]}
              castShadow
            >
              <sphereGeometry args={[1, 14, 8]} />
              <meshStandardMaterial roughness={0.6} />
            </mesh>
          </group>
        ))}
      </group>
      {flower && (
        <group ref={bloom} visible={false}>
          <mesh castShadow>
            <sphereGeometry args={[0.42, 16, 12]} />
            <meshStandardMaterial color={tall > 1 ? '#5a3a1c' : flower} roughness={0.8} />
          </mesh>
          {Array.from({ length: tall === 0.8 ? 0 : 14 }, (_, i) => (
            <group key={i} rotation={[0, (i / 14) * Math.PI * 2, 0]}>
              <mesh position={[0.72, 0.05, 0]} scale={[0.42, 0.05, 0.16]}>
                <sphereGeometry args={[1, 10, 6]} />
                <meshStandardMaterial color={flower} roughness={0.6} />
              </mesh>
            </group>
          ))}
        </group>
      )}
    </>
  );
}

const BUBBLES = 16;

/** La ramita, sus burbujas y la luz de la lámpara. */
function Weed({ entity, model: { height: h }, runtime }: Shown<'waterweed'>) {
  const bubbles = useRef<Group>(null);
  const beam = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    const weed = runtime.apparatusOf(entity.id);
    if (!(weed instanceof Waterweed)) return;
    if (beam.current) {
      beam.current.visible = weed.light > 0;
      (beam.current.material as MeshStandardMaterial).opacity = 0.05 + weed.light * 0.3;
    }
    if (!bubbles.current) return;
    // Cada una tarda dos segundos en subir: a la vez hay las que salen en ese tiempo.
    const rising = (weed.rate / 60) * 2;
    for (const [i, bubble] of bubbles.current.children.entries()) {
      const rise = (clock.elapsedTime / 2 + i * 0.618) % 1;
      // Con pocas, unas veces hay una y otras ninguna.
      const turn = Math.floor(clock.elapsedTime / 2 + i * 0.618);
      const luck = (Math.sin(turn * 12.9 + i * 78.2) + 1) / 2;
      bubble.visible = i < Math.ceil(rising) && luck < rising / Math.max(1, Math.ceil(rising));
      bubble.position.set(
        h * 0.03 * Math.sin(i * 2.4 + rise * 6),
        h * (0.1 + rise * 0.2),
        h * 0.03 * Math.cos(i * 1.7),
      );
    }
  });
  return (
    <>
      <mesh position={[0, h * -0.02, 0]}>
        <cylinderGeometry args={[h * 0.225, h * 0.225, h * 0.64, 28]} />
        <meshStandardMaterial
          color="#a9dcea"
          transparent
          opacity={0.35}
          roughness={0.1}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, h * -0.09, 0]}>
        <cylinderGeometry args={[h * 0.008, h * 0.008, h * 0.42, 8]} />
        <meshStandardMaterial color="#4f8f3a" />
      </mesh>
      {Array.from({ length: 11 }, (_, ring) =>
        [0, 1, 2, 3].map((k) => (
          <group
            key={`${ring}-${k}`}
            position={[0, h * (-0.28 + ring * 0.038), 0]}
            rotation={[0, k * 1.57 + ring * 0.7, 0]}
          >
            <mesh
              position={[h * 0.045, h * 0.012, 0]}
              rotation={[0, 0, 0.35]}
              scale={[h * 0.045, h * 0.004, h * 0.013]}
            >
              <sphereGeometry args={[1, 8, 6]} />
              <meshStandardMaterial color="#58a53f" roughness={0.5} />
            </mesh>
          </group>
        )),
      )}
      <group ref={bubbles}>
        {Array.from({ length: BUBBLES }, (_, i) => (
          <mesh key={i} visible={false}>
            <sphereGeometry args={[h * 0.011, 10, 8]} />
            <meshStandardMaterial color="#ffffff" transparent opacity={0.85} roughness={0.05} />
          </mesh>
        ))}
      </group>
      <mesh ref={beam} position={[h * 0.2, h * 0.13, 0]} rotation={[0, 0, -0.75]} visible={false}>
        <coneGeometry args={[h * 0.17, h * 0.5, 24, 1, true]} />
        <meshBasicMaterial color="#ffe9a8" transparent opacity={0.2} depthWrite={false} />
      </mesh>
    </>
  );
}

/** Lo que vive en los aparatos de biología. */
export function BiologyView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const shown = useMemo(
    () => Object.values(entities).filter(({ type }) => getPart(type).category === 'biology'),
    [entities],
  );
  return shown.map((entity) => {
    const model = getPart(entity.type).apparatus?.(entity.params);
    return (
      <FollowPiece key={entity.id} id={entity.id} runtime={runtime}>
        {model?.kind === 'microscope' && <Eyepiece {...{ entity, model, runtime }} />}
        {model?.kind === 'dish' && <Colonies {...{ entity, model, runtime }} />}
        {model?.kind === 'plant' && <Sprout key={model.species} {...{ entity, model, runtime }} />}
        {model?.kind === 'waterweed' && <Weed {...{ entity, model, runtime }} />}
      </FollowPiece>
    );
  });
}
