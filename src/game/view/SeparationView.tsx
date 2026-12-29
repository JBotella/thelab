import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  CanvasTexture,
  Matrix4,
  Quaternion,
  SRGBColorSpace,
  Vector3,
  type Group,
  type InstancedMesh,
  type Mesh,
  type MeshStandardMaterial,
} from 'three';
import type { ApparatusModel } from '@/entities/apparatus';
import { METAL_CELLS, SALTS } from '@/entities/separation/data';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { Chromatography, Crystals, Electrolysis, Still } from '@/systems/apparatus/chemistry';
import { FollowPiece } from './FollowPiece';

type Of<K extends ApparatusModel['kind']> = Extract<ApparatusModel, { kind: K }>;
interface Shown<K extends ApparatusModel['kind']> {
  readonly entity: EntityRecord;
  readonly model: Of<K>;
  readonly runtime: GameRuntime;
}

const WATER = '#9fd0e6';
const COPPER_WATER = '#2f7fd6';

function Liquid({ color }: { color: string }) {
  return (
    <meshStandardMaterial
      color={color}
      transparent
      opacity={0.6}
      roughness={0.15}
      depthWrite={false}
    />
  );
}

const BUBBLES = 14;

/** Un tubo: el agua, que baja según se llena de gas, su placa y las burbujas. */
function Electrode({
  entity,
  model: { liquid, tube },
  runtime,
  side,
}: Shown<'electrolysis'> & { side: -1 | 1 }) {
  const h = entity.params.height!;
  const column = useRef<Mesh>(null);
  const bubbles = useRef<Group>(null);
  const plate = useRef<Mesh>(null);
  const [low, tall] = [h * -0.36, h * 0.76];
  // El negativo, a la izquierda, da el hidrógeno.
  const isNegative = side < 0;
  useFrame(({ clock }) => {
    const cell = runtime.apparatusOf(entity.id);
    if (!(cell instanceof Electrolysis)) return;
    const level = Math.max(0.02, 1 - (isNegative ? cell.hydrogen : cell.oxygen) / tube);
    if (column.current) {
      column.current.scale.y = level;
      column.current.position.y = low + (tall * level) / 2;
    }
    if (plate.current && isNegative)
      plate.current.scale.x = plate.current.scale.z = 1 + cell.copper * 0.8;
    if (!bubbles.current) return;
    const rate = Math.min(1, cell.bubbling * 2) * (isNegative ? 1 : 0.5);
    for (const [k, bubble] of bubbles.current.children.entries()) {
      const rise = (clock.elapsedTime * 0.35 + k * 0.618) % 1;
      bubble.visible = rate > 0 && k < Math.ceil(BUBBLES * rate);
      bubble.position.set(
        h * 0.035 * Math.sin(k * 2.4),
        low + h * 0.18 + rise * Math.max(0, tall * level - h * 0.18),
        h * 0.035 * Math.cos(k * 3.7),
      );
    }
  });
  return (
    <group position={[side * h * 0.22, 0, 0]}>
      <mesh ref={column}>
        <cylinderGeometry args={[h * 0.066, h * 0.066, tall, 20]} />
        <Liquid color={liquid === 'copper' ? COPPER_WATER : WATER} />
      </mesh>
      <mesh ref={plate} position={[0, low + h * 0.09, 0]}>
        <cylinderGeometry args={[h * 0.014, h * 0.014, h * 0.18, 12]} />
        <meshStandardMaterial
          color={liquid === 'copper' ? '#b8642a' : '#d8dcdf'}
          metalness={0.85}
          roughness={0.3}
        />
      </mesh>
      <group ref={bubbles}>
        {Array.from({ length: BUBBLES }, (_, k) => (
          <mesh key={k} visible={false}>
            <sphereGeometry args={[h * 0.009, 8, 6]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.8} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** Las dos placas y su líquido. */
function Plates({ model: { left, right, height: h } }: Shown<'cell'>) {
  return (
    <>
      <mesh position={[0, h * -0.16, 0]}>
        <cylinderGeometry args={[h * 0.375, h * 0.375, h * 0.62, 28]} />
        <Liquid color="#cfe3d2" />
      </mesh>
      {[left, right].map((metal, i) => (
        <mesh key={i} position={[(i ? 1 : -1) * h * 0.22, h * 0.04, 0]} castShadow>
          <boxGeometry args={[h * 0.035, h * 0.96, h * 0.3]} />
          <meshStandardMaterial
            color={METAL_CELLS[metal]!.color}
            metalness={0.75}
            roughness={0.35}
          />
        </mesh>
      ))}
    </>
  );
}

/** La mezcla que hierve, lo que cae y el vaso que se llena. */
function Distilling({ entity, model: { height: h, millilitres }, runtime }: Shown<'still'>) {
  const flask = useRef<Mesh>(null);
  const glass = useRef<Mesh>(null);
  const drop = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    const still = runtime.apparatusOf(entity.id);
    if (!(still instanceof Still)) return;
    const full = still.left > 0 ? still.left / millilitres : 1;
    if (flask.current) {
      flask.current.scale.y = Math.max(0.05, full);
      flask.current.position.y = h * (-0.4 + 0.13 * full);
    }
    const caught = Math.min(1, still.out / millilitres);
    if (glass.current) {
      glass.current.visible = caught > 0.002;
      glass.current.scale.y = Math.max(0.01, caught);
      glass.current.position.y = h * (-0.49 + 0.11 * caught);
    }
    if (drop.current) {
      drop.current.visible = still.boiling > 0;
      drop.current.position.y = h * (-0.2 - 0.25 * ((clock.elapsedTime * 2.2) % 1) ** 2);
    }
  });
  return (
    <>
      <mesh ref={flask} position={[h * -0.5, h * -0.27, 0]}>
        <cylinderGeometry args={[h * 0.15, h * 0.12, h * 0.24, 24]} />
        <Liquid color="#8f1f3a" />
      </mesh>
      <mesh ref={glass} position={[h * 0.42, h * -0.4, 0]} visible={false}>
        <cylinderGeometry args={[h * 0.12, h * 0.12, h * 0.22, 24]} />
        <Liquid color="#e8f3f7" />
      </mesh>
      <mesh ref={drop} position={[h * 0.41, 0, 0]} visible={false}>
        <sphereGeometry args={[h * 0.012, 10, 8]} />
        <meshStandardMaterial color="#cfe9f5" roughness={0.1} />
      </mesh>
    </>
  );
}

const MOST = 70;
const matrix = new Matrix4();
const turn = new Quaternion();
const [spot, size, axis] = [new Vector3(), new Vector3(), new Vector3()];

/** Los cristales del fondo, cada uno con su forma. */
function Growing({ entity, model: { height: h, salt }, runtime }: Shown<'crystals'>) {
  const mesh = useRef<InstancedMesh>(null);
  const water = useRef<Mesh>(null);
  const { shape, color } = SALTS[salt]!;
  useFrame(() => {
    const crystals = runtime.apparatusOf(entity.id);
    if (!mesh.current || !(crystals instanceof Crystals)) return;
    const { seeds, level } = crystals;
    // De mm a m, en un vaso que a tamaño natural mide 8 cm de alto.
    const side = (crystals.size / 1000) * (h / 0.115);
    mesh.current.count = side > 0 ? seeds : 0;
    for (let i = 0; i < seeds; i++) {
      const angle = i * 2.39996;
      const away = Math.sqrt((i + 0.35) / seeds) * h * 0.36;
      spot.set(
        Math.cos(angle) * away,
        h * -0.17 + side * 0.42 + (seeds > 20 ? (i % 3) * side * 0.5 : 0),
        Math.sin(angle) * away,
      );
      axis.set(Math.sin(i * 1.7), 1, Math.cos(i * 2.9)).normalize();
      turn.setFromAxisAngle(axis, i * 1.3);
      const uneven = 0.8 + 0.4 * ((i * 0.618) % 1);
      size.setScalar(side * uneven);
      mesh.current.setMatrixAt(i, matrix.compose(spot, turn, size));
    }
    mesh.current.instanceMatrix.needsUpdate = true;
    if (water.current) {
      water.current.scale.y = level;
      water.current.position.y = h * (-0.18 + 0.26 * level);
    }
  });
  return (
    <>
      <instancedMesh
        key={shape}
        ref={mesh}
        args={[undefined, undefined, MOST]}
        frustumCulled={false}
        castShadow
      >
        {shape === 'cube' && <boxGeometry args={[1, 1, 1]} />}
        {shape === 'octahedron' && <octahedronGeometry args={[0.8]} />}
        {shape === 'prism' && <cylinderGeometry args={[0.45, 0.6, 1.3, 4, 1]} />}
        <meshStandardMaterial
          color={color}
          roughness={0.12}
          metalness={0.05}
          transparent
          opacity={0.9}
          flatShading
        />
      </instancedMesh>
      <mesh ref={water} position={[0, h * 0.08, 0]}>
        <cylinderGeometry args={[h * 0.42, h * 0.42, h * 0.52, 28]} />
        <Liquid color={shape === 'prism' ? '#3d8be0' : WATER} />
      </mesh>
    </>
  );
}

const [WIDE, TALL] = [96, 384];

/** La tira de papel, mojada hasta donde ha subido el agua. */
function Paper({ entity, model: { height: h, length }, runtime }: Shown<'paper'>) {
  const mesh = useRef<Mesh>(null);
  const drawn = useRef(-1);
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [WIDE, TALL];
    const created = new CanvasTexture(canvas);
    created.colorSpace = SRGBColorSpace;
    return created;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  useFrame(() => {
    const paper = runtime.apparatusOf(entity.id);
    if (!mesh.current || !(paper instanceof Chromatography)) return;
    const { front, spots, model } = paper;
    const mark = front + model.ink * 10;
    if (Math.abs(mark - drawn.current) < length / TALL) return;
    drawn.current = mark;
    const { map } = mesh.current.material as MeshStandardMaterial;
    const context = (map!.image as HTMLCanvasElement).getContext('2d')!;
    // De la tira, la raya está a un sexto; por debajo, el agua.
    const base = TALL * 0.84;
    const at = (metres: number) => base - (metres / length) * TALL * 0.8;
    context.globalAlpha = 1;
    context.fillStyle = '#fbf9f2';
    context.fillRect(0, 0, WIDE, TALL);
    context.fillStyle = '#e6e6dc';
    context.fillRect(0, at(front), WIDE, TALL - at(front));
    for (const { color, at: up, wide } of spots) {
      const y = at(up);
      const spread = Math.max(5, (wide / length) * TALL * 0.8);
      const fade = context.createLinearGradient(0, y - spread, 0, y + spread);
      fade.addColorStop(0, `${color}00`);
      fade.addColorStop(0.5, color);
      fade.addColorStop(1, `${color}00`);
      // Al principio están todos en el mismo sitio, y juntos se ven negros.
      context.globalCompositeOperation = 'multiply';
      context.fillStyle = fade;
      context.fillRect(WIDE * 0.16, y - spread, WIDE * 0.68, spread * 2);
      context.globalCompositeOperation = 'source-over';
    }
    map!.needsUpdate = true;
  });
  return (
    <>
      <mesh ref={mesh} position={[0, h * 0.03, 0]}>
        <boxGeometry args={[h * 0.2, h * 0.86, h * 0.006]} />
        <meshStandardMaterial map={texture} roughness={0.9} />
      </mesh>
      <mesh position={[0, h * -0.42, 0]}>
        <cylinderGeometry args={[h * 0.225, h * 0.225, h * 0.12, 24]} />
        <Liquid color={WATER} />
      </mesh>
    </>
  );
}

/** Lo que cambia dentro de los aparatos de química. */
export function SeparationView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const shown = useMemo(
    () => Object.values(entities).filter(({ type }) => getPart(type).category === 'separation'),
    [entities],
  );
  return shown.map((entity) => {
    const model = getPart(entity.type).apparatus?.(entity.params);
    return (
      <FollowPiece key={entity.id} id={entity.id} runtime={runtime}>
        {model?.kind === 'electrolysis' && (
          <>
            <Electrode {...{ entity, model, runtime }} side={-1} />
            <Electrode {...{ entity, model, runtime }} side={1} />
          </>
        )}
        {model?.kind === 'cell' && <Plates {...{ entity, model, runtime }} />}
        {model?.kind === 'still' && <Distilling {...{ entity, model, runtime }} />}
        {model?.kind === 'crystals' && <Growing {...{ entity, model, runtime }} />}
        {model?.kind === 'paper' && <Paper {...{ entity, model, runtime }} />}
      </FollowPiece>
    );
  });
}
