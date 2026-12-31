import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Color, Object3D, Vector3, type InstancedMesh, type Mesh } from 'three';
import { toWorld } from '@/systems/electricity/terminals';
import { effects } from '@/engine/rendering/effects';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import type { Offcut } from '@/game/runtime/Cuts';
import { createCut } from './cutGeometry';
import { useMaterialLibrary } from './MaterialLibraryContext';

/** Puntos de cordón que se dibujan, y m de radio de cada uno. */
const BEADS = 400;
const BEAD = 0.0032;
/** Chispas de cada corte, y s que dura cada una. */
const SPARKS = 16;
const LASTS = 0.45;
const GRAVITY = 9.81;
const [HOT, SPARK, SMOKE] = [new Color('#ffd9a0'), new Color('#ffb347'), new Color('#8d8a86')];
const [at, way] = [new Vector3(), new Vector3()];
const holder = new Object3D();
const scatter = (i: number, seed: number) =>
  Math.abs((Math.sin(i * 127.1 + seed * 311.7) * 43758.5453) % 1);

function Loose({ offcut, runtime }: { offcut: Offcut; runtime: GameRuntime }) {
  const ref = useRef<Mesh>(null);
  const materials = useMaterialLibrary();
  const geometry = useMemo(() => createCut(offcut.kerf), [offcut]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(() => {
    if (!ref.current || !runtime.offcuts.includes(offcut)) return;
    const { position, rotation } = runtime.offcutPose(offcut);
    ref.current.position.set(...position);
    ref.current.quaternion.set(...rotation);
  });
  return (
    <mesh
      ref={ref}
      geometry={geometry}
      material={materials.get(offcut.materialId)}
      castShadow
      receiveShadow
    />
  );
}

/** Los trozos cortados, los cordones de soldadura y las chispas. */
export function CutsView({ runtime }: { runtime: GameRuntime }) {
  const [offcuts, setOffcuts] = useState<readonly Offcut[]>([]);
  const beads = useRef<InstancedMesh>(null);

  useFrame(({ clock }) => {
    if (
      runtime.offcuts.length !== offcuts.length ||
      runtime.offcuts.some((one, i) => one !== offcuts[i])
    )
      setOffcuts([...runtime.offcuts]);
    const mesh = beads.current;
    if (mesh) {
      let count = 0;
      for (const bead of runtime.beads.slice(0, BEADS)) {
        const pose = runtime.isGone(bead.on) ? null : runtime.poseOf(bead.on);
        if (!pose) continue;
        holder.position.set(...toWorld(pose, bead.at));
        const size = BEAD * (0.8 + 0.5 * scatter(count, 1));
        holder.scale.setScalar(size);
        holder.updateMatrix();
        mesh.setMatrixAt(count++, holder.matrix);
      }
      mesh.count = count;
      mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
    const time = clock.elapsedTime;
    for (const { at: point, along, kind } of runtime.sears) {
      at.set(...point);
      effects.puff(at, 0.02, { color: HOT, opacity: 0.8, glow: 1 });
      const isCut = kind === 'cut';
      for (let i = 0; i < (isCut ? SPARKS : SPARKS / 4); i++) {
        const turns = time / LASTS + scatter(i, 2);
        const [t, round] = [(turns % 1) * LASTS, Math.floor(turns)];
        const spread = (k: number) => (scatter(i, round * 0.37 + k) - 0.5) * (isCut ? 1.6 : 2.4);
        const speed = (isCut ? 2.6 : 1.1) * (0.5 + scatter(i, round * 0.11));
        const [vx, vy, vz] = [along[0] + spread(1), along[1] + spread(2), along[2] + spread(3)];
        at.set(...point);
        at.x += vx * speed * t;
        at.y += vy * speed * t - (GRAVITY * t * t) / 2;
        at.z += vz * speed * t;
        way.set(vx * speed, vy * speed - GRAVITY * t, vz * speed).multiplyScalar(0.02);
        const opacity = 1 - t / LASTS;
        effects.streak(at, way, 0.0018, { color: SPARK, opacity });
      }
      at.set(...point);
      const life = (time * 0.7) % 1;
      at.y += life * 0.25;
      const opacity = 0.18 * Math.sin(life * Math.PI);
      effects.puff(at, 0.03 + life * 0.08, { color: SMOKE, opacity, worn: life });
    }
  });

  return (
    <>
      {offcuts.map((offcut) => (
        <Loose key={offcut.body.handle} offcut={offcut} runtime={runtime} />
      ))}
      <instancedMesh
        ref={beads}
        args={[undefined, undefined, BEADS]}
        visible={false}
        frustumCulled={false}
      >
        <sphereGeometry args={[1, 10, 8]} />
        <meshStandardMaterial color="#b08d4a" roughness={0.35} metalness={0.9} />
      </instancedMesh>
    </>
  );
}
