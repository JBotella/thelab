import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, Vector3, type Group, type Mesh, type MeshBasicMaterial } from 'three';
import { LASERS, THROW } from '@/game/level/lasers';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { colorOf } from '@/systems/optics/light';
import { orders } from '@/systems/optics/diffraction';
import { BAND, PatternPaint } from './patternPaint';

const { y: Y, z: Z, from: FROM, target: TARGET, screen: SCREEN, wide: WIDE } = LASERS;
/** Haces que se dibujan, como mucho. */
const RAYS = 9;
/** Dónde están los espejos del interferómetro, desde el soporte. */
const FAR = 0.34;
const UP = new Vector3(0, 1, 0);
const way = new Vector3();

/** De dónde a dónde va cada haz, en x y z. */
type Ray = readonly [x0: number, z0: number, x1: number, z1: number];
function raysOf(runtime: GameRuntime): Ray[] {
  const { target, color } = runtime.rigs.lasers;
  const into: Ray = [FROM, Z, TARGET, Z];
  const end = SCREEN + 0.02;
  if (target.kind === 'interferometer')
    return [
      into,
      [TARGET, Z, TARGET - FAR, Z],
      [TARGET, Z, TARGET, Z + FAR],
      [TARGET - FAR, Z, end, Z],
    ];
  if (target.kind !== 'grating') return [into, [TARGET, Z, end, Z]];
  return [
    into,
    ...orders(target.apart, color.wavelength)
      .map((angle) => THROW * Math.tan(angle))
      .filter((off) => Math.abs(off) < WIDE / 2)
      // Los de orden par salen muy flojos; primero, los del centro.
      .sort((a, b) => Math.abs(a) - Math.abs(b))
      .slice(0, RAYS - 1)
      .map((off): Ray => [TARGET, Z, end, Z - off]),
  ];
}

/** El haz, lo que tiene delante y el dibujo de la pantalla. */
export function LasersView({ runtime }: { runtime: GameRuntime }) {
  const paint = useMemo(() => new PatternPaint(), []);
  useEffect(() => () => paint.dispose(), [paint]);
  const screen = useRef<Mesh>(null);
  const rays = useRef<(Mesh | null)[]>([]);
  const card = useRef<Mesh>(null);
  const mirrors = useRef<Group>(null);

  useFrame(() => {
    const rig = runtime.rigs.lasers;
    const { target } = rig;
    const isNear = rig.watches(runtime.eye);
    if (screen.current) screen.current.visible = rig.isOn;
    const isSplit = target.kind === 'interferometer';
    if (card.current) card.current.visible = !isSplit;
    if (mirrors.current) mirrors.current.visible = isSplit;
    // Desde fuera de la sala no hace falta volver a pintarlo.
    if (!isNear) return;
    const color = colorOf(rig.color.wavelength * 1e9);
    paint.draw(target, rig.color.wavelength, color);
    const beams = rig.isOn ? raysOf(runtime) : [];
    rays.current.forEach((ray, i) => {
      if (!ray) return;
      const beam = beams[i];
      ray.visible = beam !== undefined;
      if (!beam) return;
      const [x0, z0, x1, z1] = beam;
      way.set(x1 - x0, 0, z1 - z0);
      const length = way.length();
      ray.position.set((x0 + x1) / 2, Y, (z0 + z1) / 2);
      ray.quaternion.setFromUnitVectors(UP, way.divideScalar(length));
      ray.scale.set(1, length, 1);
      const material = ray.material as MeshBasicMaterial;
      material.color.setRGB(...color);
      const share = i < 2 ? 1 : 0.55;
      material.opacity = (rig.isSmoky ? 0.55 : 0.035) * share;
    });
  });

  return (
    <>
      <mesh ref={screen} position={[SCREEN - 0.018, Y, Z]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[WIDE, BAND]} />
        <meshBasicMaterial
          map={paint.texture}
          transparent
          blending={AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {Array.from({ length: RAYS }, (_, i) => (
        <mesh
          key={i}
          ref={(one) => {
            rays.current[i] = one;
          }}
          renderOrder={3}
        >
          <cylinderGeometry args={[0.004, 0.004, 1, 8, 1, true]} />
          <meshBasicMaterial
            transparent
            blending={AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}
      <mesh position={[TARGET, 1.07, Z]} castShadow>
        <cylinderGeometry args={[0.02, 0.05, 0.18, 16]} />
        <meshStandardMaterial color="#c8d0d4" roughness={0.3} metalness={0.85} />
      </mesh>
      <mesh ref={card} position={[TARGET, Y, Z]} castShadow>
        <boxGeometry args={[0.012, 0.18, 0.18]} />
        <meshStandardMaterial color="#15181b" roughness={0.9} />
      </mesh>
      <group ref={mirrors} position={[TARGET, Y, Z]}>
        <mesh rotation={[0, Math.PI / 4, 0]}>
          <boxGeometry args={[0.012, 0.14, 0.16]} />
          <meshStandardMaterial color="#bfe4f2" roughness={0.05} transparent opacity={0.45} />
        </mesh>
        {(
          [
            [0, FAR, 0],
            [-FAR, 0, Math.PI / 2],
          ] as const
        ).map(([x, z, turn]) => (
          <mesh key={turn} position={[x, 0, z]} rotation={[0, turn, 0]} castShadow>
            <boxGeometry args={[0.14, 0.14, 0.02]} />
            <meshStandardMaterial color="#e8eef0" roughness={0.05} metalness={1} />
          </mesh>
        ))}
      </group>
    </>
  );
}
