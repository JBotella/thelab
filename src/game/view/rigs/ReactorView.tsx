import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { AdditiveBlending, BackSide, type Group, type MeshBasicMaterial } from 'three';
import { sound } from '@/engine/audio/SoundEngine';
import { REACTOR } from '@/game/level/reactor';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { heardAt } from '../heardAt';

const { x: X, y: Y, z: Z, major: MAJOR, minor: MINOR } = REACTOR;
const COILS = 12;
/** Radianes que se le han quitado a la vasija, del lado del pupitre, para ver dentro. */
const OPEN = 1.9;
const LAYERS = [
  { size: 0.94, opacity: 0.16 },
  { size: 0.78, opacity: 0.12 },
  { size: 0.55, opacity: 0.1 },
  { size: 0.3, opacity: 0.1 },
] as const;

/** La vasija abierta, las bobinas y el anillo de plasma. */
export function ReactorView({ runtime }: { runtime: GameRuntime }) {
  const plasma = useRef<Group>(null);
  const layers = useRef<(MeshBasicMaterial | null)[]>([]);
  const broken = useRef(0);

  useFrame(({ camera, clock }) => {
    const rig = runtime.rigs.reactor;
    const t = clock.elapsedTime;
    if (plasma.current) {
      plasma.current.visible = rig.glow > 0 || rig.flash > 0;
      // Al romperse, se va contra la pared.
      const wobble = rig.flash > 0 ? 0.1 * rig.flash : 0.006;
      plasma.current.position.set(Math.sin(t * 31) * wobble, Math.sin(t * 23) * wobble, 0);
    }
    // Muy caliente ya no da luz visible: solo brilla el borde, que está más frío.
    const hot = Math.min(1, rig.plasma.heat / 8);
    layers.current.forEach((layer, i) => {
      if (!layer) return;
      const inner = i / (LAYERS.length - 1);
      const flicker = 1 + 0.08 * Math.sin(t * (17 + 6 * i));
      layer.opacity =
        LAYERS[i]!.opacity * rig.glow * flicker * (1 - 0.7 * hot * inner) + rig.flash * 0.5;
      if (rig.flash > 0) layer.color.setRGB(1, 0.95, 1);
      else layer.color.setRGB(1, 0.32 + 0.25 * hot * inner, 0.62 + 0.38 * hot);
    });
    if (rig.breaks > broken.current) {
      const { away, isWalled } = heardAt([X, Y, Z], camera.position.toArray());
      sound.crackle((isWalled ? 0.2 : 1) / (1 + (away / 6) ** 2));
    }
    broken.current = rig.breaks;
  });

  return (
    <group position={[X, Y, Z]}>
      {/* El hueco mira a −X, al pupitre. */}
      <group rotation={[-Math.PI / 2, 0, 0]}>
        <group rotation={[0, 0, Math.PI + OPEN / 2]}>
          <mesh castShadow>
            <torusGeometry args={[MAJOR, MINOR, 20, 60, Math.PI * 2 - OPEN]} />
            <meshStandardMaterial color="#aeb8bd" roughness={0.35} metalness={0.75} />
          </mesh>
          <mesh>
            <torusGeometry args={[MAJOR, MINOR - 0.02, 20, 60, Math.PI * 2 - OPEN]} />
            <meshStandardMaterial color="#4a4f55" roughness={0.6} metalness={0.5} side={BackSide} />
          </mesh>
        </group>
        <group ref={plasma}>
          {LAYERS.map(({ size }, i) => (
            <mesh key={size} renderOrder={3 + i}>
              <torusGeometry args={[MAJOR, MINOR * 0.86 * size, 16, 72]} />
              <meshBasicMaterial
                ref={(one) => {
                  layers.current[i] = one;
                }}
                transparent
                opacity={0}
                blending={AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
          ))}
        </group>
      </group>
      {Array.from({ length: COILS }, (_, i) => {
        const angle = ((i + 0.5) / COILS) * Math.PI * 2;
        return (
          <mesh
            key={i}
            position={[Math.cos(angle) * MAJOR, 0, Math.sin(angle) * MAJOR]}
            rotation={[0, -angle, 0]}
            scale={[1, 1.12, 1]}
            castShadow
          >
            <torusGeometry args={[MINOR + 0.13, 0.055, 10, 36]} />
            <meshStandardMaterial color="#e76624" roughness={0.45} metalness={0.3} />
          </mesh>
        );
      })}
      {[-0.78, 0.78].map((y) => (
        <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[MAJOR + 0.2, 0.06, 10, 60]} />
          <meshStandardMaterial color="#b8703f" roughness={0.35} metalness={0.75} />
        </mesh>
      ))}
    </group>
  );
}
