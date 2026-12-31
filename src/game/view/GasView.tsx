import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Color, Matrix4, type Group, type InstancedMesh, type Mesh, Vector3 } from 'three';
import { effects } from '@/engine/rendering/effects';
import type { ApparatusModel } from '@/entities/apparatus';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { BALL, ParticleBox, PARTICLES, SteamEngine, Syringe } from '@/systems/apparatus/gases';
import { controlOf } from '@/systems/electricity/terminals';
import { FollowPiece } from './FollowPiece';

const FIRE = new Color('#ff7a1e');
const [place, reach] = [new Vector3(), new Vector3()];

type Of<K extends ApparatusModel['kind']> = Extract<ApparatusModel, { kind: K }>;

/** El émbolo y su vástago, donde estén ahora. */
function Plunger({
  entity,
  model: { radius, length, capacity },
  runtime,
}: {
  entity: EntityRecord;
  model: Of<'syringe'>;
  runtime: GameRuntime;
}) {
  const group = useRef<Group>(null);
  useFrame(() => {
    const syringe = runtime.apparatusOf(entity.id);
    const control = controlOf(useWorldStore.getState().world, entity) / 100;
    const share =
      syringe instanceof Syringe && syringe.volume ? syringe.volume / capacity : control;
    if (group.current) group.current.position.x = length * (share - 0.5);
  });
  return (
    <group ref={group}>
      <mesh rotation={[0, 0, Math.PI / 2]} position={[radius * 0.25, 0, 0]} castShadow>
        <cylinderGeometry args={[radius * 0.97, radius * 0.97, radius * 0.5, 28]} />
        <meshStandardMaterial color="#20262a" roughness={0.8} />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 2]} position={[length * 0.52, 0, 0]} castShadow>
        <cylinderGeometry args={[radius * 0.22, radius * 0.22, length, 16]} />
        <meshStandardMaterial color="#c9ced2" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 2]} position={[length * 1.03, 0, 0]} castShadow>
        <cylinderGeometry args={[radius * 0.9, radius * 0.9, radius * 0.18, 28]} />
        <meshStandardMaterial color="#ff7a1a" roughness={0.5} />
      </mesh>
    </group>
  );
}

const matrix = new Matrix4();
const color = new Color();

/** Las moléculas: azules las lentas y rojas las rápidas. */
function Molecules({
  entity,
  model: { side },
  runtime,
}: {
  entity: EntityRecord;
  model: Of<'particles'>;
  runtime: GameRuntime;
}) {
  const mesh = useRef<InstancedMesh>(null);
  useFrame(() => {
    const box = runtime.apparatusOf(entity.id);
    if (!mesh.current || !(box instanceof ParticleBox)) return;
    const { at, velocity: v } = box;
    const mean = box.reading.quantities.find(({ key }) => key === 'speed')?.value || 1;
    for (let i = 0; i < PARTICLES; i++) {
      const k = i * 3;
      matrix.makeTranslation(at[k]! * side, at[k + 1]! * side, at[k + 2]! * side);
      mesh.current.setMatrixAt(i, matrix);
      const share = Math.min(1, Math.hypot(v[k]!, v[k + 1]!, v[k + 2]!) / mean / 1.8);
      mesh.current.setColorAt(i, color.setHSL(0.62 * (1 - share), 0.85, 0.55));
    }
    mesh.current.instanceMatrix.needsUpdate = true;
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, PARTICLES]} frustumCulled={false}>
      <sphereGeometry args={[BALL * side, 12, 8]} />
      <meshStandardMaterial roughness={0.4} />
    </instancedMesh>
  );
}

/** El vástago del pistón, que sube y baja con cada vuelta, y el fuego del hogar. */
function Steam({ entity, runtime }: { entity: EntityRecord; runtime: GameRuntime }) {
  const rod = useRef<Group>(null);
  const fire = useRef<Mesh>(null);
  const body = useRef<Group>(null);
  const h = entity.params.height!;
  useFrame(({ clock }) => {
    const engine = runtime.apparatusOf(entity.id);
    const turned = engine instanceof SteamEngine ? engine.turned : 0;
    if (rod.current) rod.current.position.y = h * (-0.12 + 0.07 * Math.cos(turned * 2 * Math.PI));
    if (!fire.current) return;
    const level = controlOf(useWorldStore.getState().world, entity) / 100;
    fire.current.visible = level > 0 && runtime.isActive(entity.id);
    fire.current.scale.y = Math.max(0.01, level * (0.85 + 0.15 * Math.sin(clock.elapsedTime * 17)));
    if (!fire.current.visible) return;
    for (let i = 0; i < 4; i++) {
      place.set(h * (i / 3 - 0.5) * 0.2, h * -0.04, h * 0.008);
      reach.set(0, h * (0.05 + 0.08 * level), 0);
      const look = { color: FIRE, opacity: 0.9, seed: i * 0.27 };
      effects.flame(
        place.add(fire.current.position).applyMatrix4(body.current!.matrixWorld),
        reach,
        h * 0.045,
        look,
      );
    }
  });
  return (
    <>
      <group ref={body} />
      <group ref={rod}>
        <mesh position={[0, 0, h * 0.19]} castShadow>
          <cylinderGeometry args={[h * 0.02, h * 0.02, h * 0.34, 12]} />
          <meshStandardMaterial color="#d5dadd" metalness={0.85} roughness={0.25} />
        </mesh>
        <mesh position={[0, h * 0.17, h * 0.19]} castShadow>
          <boxGeometry args={[h * 0.14, h * 0.04, h * 0.05]} />
          <meshStandardMaterial color="#c3271b" roughness={0.5} />
        </mesh>
      </group>
      <mesh ref={fire} position={[h * -0.62, h * -0.37, h * 0.222]}>
        <boxGeometry args={[h * 0.26, h * 0.08, h * 0.006]} />
        <meshBasicMaterial color="#ff9a2e" toneMapped={false} />
      </mesh>
    </>
  );
}

/** Lo que se mueve en los aparatos de gases. */
export function GasView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const shown = useMemo(
    () => Object.values(entities).filter(({ type }) => getPart(type).category === 'gases'),
    [entities],
  );
  return shown.map((entity) => {
    const model = getPart(entity.type).apparatus?.(entity.params);
    const content =
      (model?.kind === 'syringe' && <Plunger {...{ entity, model, runtime }} />) ||
      (model?.kind === 'particles' && <Molecules {...{ entity, model, runtime }} />) ||
      (model?.kind === 'steam' && <Steam {...{ entity, runtime }} />);
    return (
      content && (
        <FollowPiece key={entity.id} id={entity.id} runtime={runtime}>
          {content}
        </FollowPiece>
      )
    );
  });
}
