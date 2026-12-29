import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group, Mesh } from 'three';
import type { ApparatusModel } from '@/entities/apparatus';
import { FRAMES, STRENGTHS } from '@/entities/ground/data';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { Press, Tower } from '@/systems/apparatus/ground';
import { STOREY } from '@/systems/materials/quake';
import { FollowPiece } from './FollowPiece';

type Of<K extends ApparatusModel['kind']> = Extract<ApparatusModel, { kind: K }>;
interface Shown<K extends ApparatusModel['kind']> {
  readonly entity: EntityRecord;
  readonly model: Of<K>;
  readonly runtime: GameRuntime;
}

/** La probeta y la mordaza que se mueve. */
function Specimen({ entity, model: { height: h, material, pulls }, runtime }: Shown<'press'>) {
  const grip = useRef<Group>(null);
  const lower = useRef<Mesh>(null);
  const upper = useRef<Mesh>(null);
  const { color, metal, stretch, rubber } = STRENGTHS[material]!;
  const [long, thick, foot] = [h * 0.1, h * 0.016, h * -0.28];
  useFrame(() => {
    const press = runtime.apparatusOf(entity.id);
    const [strain, broken] = press instanceof Press ? [press.strain, press.broken] : [0, false];
    const now = long * (pulls ? 1 + strain : 1 - strain);
    // Rota, las dos mitades se separan un poco.
    const gap = broken ? long * (pulls ? 0.12 : 0) : 0;
    if (grip.current) grip.current.position.y = foot + now + gap;
    // El volumen no cambia: si se alarga, adelgaza. Y antes de partirse, por el centro.
    const slim = pulls ? 1 / Math.sqrt(1 + strain) : 1 / Math.sqrt(Math.max(0.2, 1 - strain));
    const neck = pulls && metal ? 1 - 0.45 * Math.max(0, (strain / stretch - 0.8) / 0.2) : 1;
    for (const [mesh, side] of [
      [lower.current, -1],
      [upper.current, 1],
    ] as const) {
      if (!mesh) continue;
      mesh.scale.set(slim, now / 2, slim);
      mesh.position.y = foot + now / 2 + side * (now / 4) + (side > 0 ? gap : 0);
      mesh.rotation.z = broken && !pulls ? side * 0.35 : 0;
      mesh.scale.x *= 0.5 + neck / 2;
      mesh.scale.z *= 0.5 + neck / 2;
    }
  });
  const surface = (
    <meshStandardMaterial
      color={color}
      metalness={metal ? 0.8 : 0}
      roughness={rubber ? 0.9 : 0.35}
    />
  );
  return (
    <>
      <mesh ref={lower} castShadow>
        <cylinderGeometry args={[thick, thick, 1, 20]} />
        {surface}
      </mesh>
      <mesh ref={upper} castShadow>
        <cylinderGeometry args={[thick, thick, 1, 20]} />
        {surface}
      </mesh>
      <group ref={grip}>
        <mesh position={[0, h * 0.025, 0]} castShadow>
          <boxGeometry args={[h * 0.36, h * 0.05, h * 0.09]} />
          <meshStandardMaterial color="#ff7a1a" roughness={0.5} />
        </mesh>
      </group>
    </>
  );
}

/** Veces que se exagera el vaivén: de verdad, medio metro en 30 pisos ni se ve. */
const EXAGGERATED = 6;

/** Los pisos, torcidos como lo esté el edificio. */
function Floors({ entity, model, runtime }: Shown<'tower'>) {
  const { height: h, floors, frame, damper } = model;
  const slabs = useRef<Group>(null);
  const ball = useRef<Group>(null);
  const { color } = FRAMES[frame]!;
  const [base, tall, wide] = [h * -0.42, h * 0.92, h * 0.28];
  const storey = tall / floors;
  useFrame(() => {
    const tower = runtime.apparatusOf(entity.id);
    if (!slabs.current || !(tower instanceof Tower)) return;
    const real = (tall / (floors * STOREY)) * EXAGGERATED;
    const { fallen } = tower;
    // Caen todos a la vez, y los de arriba tienen más camino.
    const drop = fallen === null ? 0 : Math.min(1, (fallen / 0.9) ** 2);
    const lean = Math.sign(tower.top || 1);
    for (const [i, slab] of slabs.current.children.entries()) {
      const share = (i + 1) / floors;
      const bent = Math.sin((share * Math.PI) / 2);
      const pile = base + (i + 0.5) * h * 0.012;
      slab.position.x =
        tower.top * real * bent + drop * lean * wide * 0.5 * share * Math.sin(i * 2.7 + 1);
      slab.position.y = (base + storey * (i + 0.5)) * (1 - drop) + pile * drop;
      slab.position.z = drop * wide * 0.25 * Math.sin(i * 4.1);
      slab.rotation.set(drop * 0.25 * Math.sin(i * 3.3), drop * 0.8 * Math.sin(i * 1.9), 0);
      slab.scale.y = 1 - drop * 0.85;
    }
    if (ball.current) {
      ball.current.visible = damper && fallen === null;
      ball.current.position.x = tower.weight * real;
    }
  });
  return (
    <>
      <group ref={slabs}>
        {Array.from({ length: floors }, (_, i) => (
          <group key={i}>
            <mesh position={[0, storey * 0.42, 0]} castShadow receiveShadow>
              <boxGeometry args={[wide, storey * 0.16, wide]} />
              <meshStandardMaterial color="#d6d8d4" roughness={0.8} />
            </mesh>
            {[-1, 1].flatMap((x) =>
              [-1, 1].map((z) => (
                <mesh
                  key={`${x}${z}`}
                  position={[x * wide * 0.42, -storey * 0.08, z * wide * 0.42]}
                >
                  <boxGeometry args={[wide * 0.09, storey * 0.86, wide * 0.09]} />
                  <meshStandardMaterial color={color} roughness={0.6} />
                </mesh>
              )),
            )}
            <mesh position={[0, -storey * 0.08, 0]}>
              <boxGeometry args={[wide * 0.72, storey * 0.84, wide * 0.72]} />
              <meshStandardMaterial
                color="#7fb2c9"
                roughness={0.15}
                transparent
                opacity={0.45}
                depthWrite={false}
              />
            </mesh>
          </group>
        ))}
      </group>
      <group ref={ball} position={[0, base + tall + h * 0.045, 0]} visible={damper}>
        <mesh castShadow>
          <sphereGeometry args={[h * 0.045, 24, 16]} />
          <meshStandardMaterial color="#e8b21a" metalness={0.7} roughness={0.25} />
        </mesh>
      </group>
    </>
  );
}

/** Los raíles de la mesa vibratoria: ellos no se mueven. */
function Rails({ entity, width: w }: { entity: EntityRecord; width: number }) {
  const { position, rotation } = entity.transform;
  return (
    <group position={[...position]} quaternion={[...rotation]}>
      {[-0.22, 0.22].map((z) => (
        <mesh key={z} position={[0, w * -0.0275, z * w]} receiveShadow>
          <boxGeometry args={[w * 0.98, w * 0.008, w * 0.1]} />
          <meshStandardMaterial color="#2c3338" metalness={0.6} roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}

/** Lo que se mueve en los aparatos de materiales y terremotos. */
export function GroundView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const shown = useMemo(
    () => Object.values(entities).filter(({ type }) => getPart(type).category === 'ground'),
    [entities],
  );
  return shown.map((entity) => {
    const model = getPart(entity.type).apparatus?.(entity.params);
    if (model?.kind === 'shaker')
      return <Rails key={entity.id} entity={entity} width={model.width} />;
    return (
      <FollowPiece key={entity.id} id={entity.id} runtime={runtime}>
        {model?.kind === 'press' && <Specimen {...{ entity, model, runtime }} />}
        {model?.kind === 'tower' && <Floors {...{ entity, model, runtime }} />}
      </FollowPiece>
    );
  });
}
