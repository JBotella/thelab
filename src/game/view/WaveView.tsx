import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  DoubleSide,
  LinearFilter,
  type Group,
  type Mesh,
  type MeshStandardMaterial,
  RGBAFormat,
  SRGBColorSpace,
} from 'three';
import { sound } from '@/engine/audio/SoundEngine';
import type { ApparatusModel } from '@/entities/apparatus';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { Fork, Speaker, Tank, Tube, VibratingString } from '@/systems/apparatus/waves';
import { COLUMNS, ROWS } from '@/systems/waves/RippleTank';
import { FollowPiece } from './FollowPiece';

type Of<K extends ApparatusModel['kind']> = Extract<ApparatusModel, { kind: K }>;
interface Shown<K extends ApparatusModel['kind']> {
  readonly entity: EntityRecord;
  readonly model: Of<K>;
  readonly runtime: GameRuntime;
}

const PARTS = 96;
/** Vaivenes por segundo que se ven: los de verdad son demasiado rápidos para el ojo. */
const SEEN = 1.3;

/** Una cinta de `PARTS` trozos, de `-half` a `half`, a la que se le cambia el borde en cada imagen. */
function useRibbon() {
  const geometry = useMemo(() => {
    const created = new BufferGeometry();
    created.setAttribute('position', new BufferAttribute(new Float32Array((PARTS + 1) * 6), 3));
    created.setIndex(
      Array.from({ length: PARTS }, (_, i) => {
        const k = i * 2;
        return [k, k + 1, k + 2, k + 1, k + 3, k + 2];
      }).flat(),
    );
    return created;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return geometry;
}

/** `edges`: alto de abajo y de arriba en cada punto, con x de 0 a 1. */
function shape(
  mesh: Mesh | null,
  from: number,
  to: number,
  edges: (share: number) => readonly [number, number],
): void {
  if (!mesh) return;
  const position = (mesh.geometry as BufferGeometry).getAttribute('position') as BufferAttribute;
  for (let i = 0; i <= PARTS; i++) {
    const share = i / PARTS;
    const x = from + (to - from) * share;
    const [low, high] = edges(share);
    position.setXYZ(i * 2, x, low, 0);
    position.setXYZ(i * 2 + 1, x, high, 0);
  }
  position.needsUpdate = true;
}

/** La cuerda, a cámara lenta, y la mancha que deja al vibrar. */
function StringLine({ entity, model: { length }, runtime }: Shown<'string'>) {
  const [line, blur] = [useRibbon(), useRibbon()];
  const lineMesh = useRef<Mesh>(null);
  const blurMesh = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    const string = runtime.apparatusOf(entity.id);
    if (!(string instanceof VibratingString)) return;
    const { amplitude, loops } = string;
    // El extremo del vibrador apenas se mueve; el otro está atado.
    const wave = (share: number) => amplitude * Math.sin(Math.PI * loops * (1 - share));
    const now = Math.sin(clock.elapsedTime * 2 * Math.PI * SEEN);
    const half = length * 0.0022;
    shape(lineMesh.current, -length / 2, length / 2, (x) => {
      const y = wave(x) * now;
      return [y - half, y + half];
    });
    shape(blurMesh.current, -length / 2, length / 2, (x) => {
      const y = Math.abs(wave(x));
      return [-y - half / 2, y + half / 2];
    });
  });
  return (
    <>
      <mesh ref={lineMesh} geometry={line} frustumCulled={false}>
        <meshBasicMaterial color="#ff7a1a" side={DoubleSide} />
      </mesh>
      <mesh ref={blurMesh} geometry={blur} position={[0, 0, -0.001]} frustumCulled={false}>
        <meshBasicMaterial
          color="#ff9d52"
          side={DoubleSide}
          transparent
          opacity={0.28}
          depthWrite={false}
        />
      </mesh>
    </>
  );
}

/** El émbolo, y cuánto se mueve el aire en cada sitio. */
function TubeInside({ entity, model: { length, radius }, runtime }: Shown<'tube'>) {
  const ribbon = useRibbon();
  const mesh = useRef<Mesh>(null);
  const piston = useRef<Group>(null);
  useFrame(() => {
    const tube = runtime.apparatusOf(entity.id);
    if (!(tube instanceof Tube)) return;
    const { air, wave, gain } = tube;
    if (piston.current) piston.current.position.x = air - length / 2;
    const most = wave > 0 ? radius * 0.85 * Math.min(1, gain / 14) : 0;
    shape(mesh.current, -length / 2, air - length / 2, (x) => {
      // Contra el émbolo el aire no puede moverse.
      const y = most * Math.abs(Math.sin((2 * Math.PI * (1 - x) * air) / (wave || 1)));
      return [-y, y];
    });
  });
  return (
    <>
      <mesh ref={mesh} geometry={ribbon} frustumCulled={false}>
        <meshBasicMaterial
          color="#1f8fd6"
          side={DoubleSide}
          transparent
          opacity={0.75}
          depthWrite={false}
        />
      </mesh>
      <group ref={piston}>
        <mesh rotation={[0, 0, Math.PI / 2]} position={[radius * 0.2, 0, 0]}>
          <cylinderGeometry args={[radius * 0.97, radius * 0.97, radius * 0.4, 28]} />
          <meshStandardMaterial color="#ff7a1a" roughness={0.5} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 2]} position={[length * 0.52, 0, 0]}>
          <cylinderGeometry args={[radius * 0.15, radius * 0.15, length, 12]} />
          <meshStandardMaterial color="#c9ced2" metalness={0.8} roughness={0.3} />
        </mesh>
      </group>
    </>
  );
}

/** El cono, que entra y sale. */
function Cone({ entity, model: { face }, runtime }: Shown<'speaker'>) {
  const cone = useRef<Group>(null);
  const size = face / 0.38;
  useFrame(({ clock }) => {
    const speaker = runtime.apparatusOf(entity.id);
    const isOn = speaker instanceof Speaker && speaker.tone !== null;
    if (cone.current)
      cone.current.position.z = face + (isOn ? size * 0.012 * Math.sin(clock.elapsedTime * 60) : 0);
  });
  return (
    <group ref={cone} position={[0, size * 0.06, face]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, size * 0.005]}>
        <cylinderGeometry args={[size * 0.13, size * 0.36, size * 0.02, 32]} />
        <meshStandardMaterial color="#20262a" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0, size * 0.015]} scale={[1, 1, 0.4]}>
        <sphereGeometry args={[size * 0.12, 20, 12]} />
        <meshStandardMaterial color="#3b454b" roughness={0.5} />
      </mesh>
    </group>
  );
}

/** Las puntas de un diapasón que vibra se ven borrosas. */
function Prongs({ entity, runtime }: Shown<'fork'>) {
  const blur = useRef<Group>(null);
  const h = entity.params.height!;
  useFrame(() => {
    const fork = runtime.apparatusOf(entity.id);
    const swing = fork instanceof Fork ? fork.swing : 0;
    if (!blur.current) return;
    blur.current.visible = swing > 0.03;
    for (const child of blur.current.children) child.scale.x = 0.3 + swing;
  });
  return (
    <group ref={blur} visible={false}>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * h * 0.0675, h * 0.35, 0]}>
          <boxGeometry args={[h * 0.09, h * 0.3, h * 0.046]} />
          <meshBasicMaterial color="#dfe6ea" transparent opacity={0.4} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

const WALL = [255, 122, 26] as const;

/** El agua vista desde arriba: claras las crestas y oscuros los valles. */
function Water({ entity, model: { width, face }, runtime }: Shown<'tank'>) {
  const mesh = useRef<Mesh>(null);
  const texture = useMemo(() => {
    const data = new Uint8Array(COLUMNS * ROWS * 4).fill(255);
    const created = new DataTexture(data, COLUMNS, ROWS, RGBAFormat);
    created.colorSpace = SRGBColorSpace;
    created.magFilter = created.minFilter = LinearFilter;
    created.flipY = true;
    created.needsUpdate = true;
    return created;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  useFrame(() => {
    const tank = runtime.apparatusOf(entity.id);
    if (!mesh.current || !(tank instanceof Tank)) return;
    const { map } = mesh.current.material as MeshStandardMaterial;
    const { data } = map!.image as { data: Uint8Array };
    const { height, walls, speed } = tank.water;
    for (let i = 0; i < height.length; i++) {
      const k = i * 4;
      if (walls[i]) {
        [data[k], data[k + 1], data[k + 2]] = WALL;
        continue;
      }
      // Una ola que se abre pierde altura: con la raíz se siguen viendo las lejanas.
      const h = height[i]!;
      const tall = Math.sign(h) * Math.sqrt(Math.min(1, Math.abs(h)));
      const light = 0.5 + 0.5 * tall;
      const shallow = speed[i]! < 1 ? 28 : 0;
      data[k] = 12 + 190 * light ** 2 + shallow;
      data[k + 1] = 70 + 170 * light + shallow;
      data[k + 2] = 120 + 130 * light;
    }
    map!.needsUpdate = true;
  });
  return (
    <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} position={[0, face, 0]}>
      <planeGeometry args={[width, (width * ROWS) / COLUMNS]} />
      <meshStandardMaterial map={texture} roughness={0.35} />
    </mesh>
  );
}

/** Lo que se ve moverse, y lo que se oye. */
export function WaveView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const shown = useMemo(
    () => Object.values(entities).filter(({ type }) => getPart(type).category === 'waves'),
    [entities],
  );
  useFrame((_, dt) => {
    sound.setTones(shown.length > 0 ? runtime.tonesHeard(dt) : []);
  });
  useEffect(() => () => sound.setTones([]), []);
  return shown.map((entity) => {
    const model = getPart(entity.type).apparatus?.(entity.params);
    const content =
      (model?.kind === 'string' && <StringLine {...{ entity, model, runtime }} />) ||
      (model?.kind === 'tube' && <TubeInside {...{ entity, model, runtime }} />) ||
      (model?.kind === 'speaker' && <Cone {...{ entity, model, runtime }} />) ||
      (model?.kind === 'fork' && <Prongs {...{ entity, model, runtime }} />) ||
      (model?.kind === 'tank' && <Water {...{ entity, model, runtime }} />);
    return (
      content && (
        <FollowPiece key={entity.id} id={entity.id} runtime={runtime}>
          {content}
        </FollowPiece>
      )
    );
  });
}
