import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group, Mesh, MeshStandardMaterial } from 'three';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { flameAt, pistonAt, strokeAt, valvesAt } from '@/systems/engines/strokes';
import { FollowPiece } from './FollowPiece';

const ALONG_X: [number, number, number] = [0, 0, -Math.PI / 2];
/** Color de lo que hay en el cilindro en cada tiempo, y cuánto se ve. */
const GAS = [
  { color: '#7fc4ff', opacity: 0.35 },
  { color: '#4c8dff', opacity: 0.6 },
  { color: '#ff8a1f', opacity: 0.85 },
  { color: '#7d8487', opacity: 0.55 },
] as const;

const Steel = ({ color = '#b9c2c6' }: { color?: string }) => (
  <meshStandardMaterial color={color} roughness={0.35} metalness={0.6} />
);

/** Lo que se mueve dentro de un motor transparente: cigüeñal, biela, pistón, válvulas y gases. */
export function EngineInside({ entity, runtime }: { entity: EntityRecord; runtime: GameRuntime }) {
  const { crank, rod, bore, head } = getPart(entity.type).strokes!(entity.params);
  const web = useRef<Group>(null);
  const link = useRef<Group>(null);
  const piston = useRef<Group>(null);
  const intake = useRef<Group>(null);
  const exhaust = useRef<Group>(null);
  const spark = useRef<Mesh>(null);
  const gas = useRef<Mesh>(null);
  const thick = bore * 0.34;
  const crown = bore * 0.5;

  useFrame(() => {
    const angle = runtime.engineOf(entity.id)?.angle ?? 0;
    const place = pistonAt(angle, { crank, rod });
    if (web.current) web.current.rotation.y = -angle;
    // La biela va del codo del cigüeñal al bulón del pistón.
    link.current?.position.set(crank * Math.cos(angle), 0, crank * Math.sin(angle));
    if (link.current) link.current.rotation.y = Math.asin((crank * Math.sin(angle)) / rod);
    piston.current?.position.setX(place);
    const { intake: opened, exhaust: open } = valvesAt(angle);
    const lift = (head - crank - rod - crown) * 0.8 + bore * 0.12;
    intake.current?.position.setX(head - opened * lift);
    exhaust.current?.position.setX(head - open * lift);
    const flame = runtime.engineOf(entity.id)?.running ? flameAt(angle) : 0;
    if (spark.current) spark.current.visible = flame > 0.85;
    const cloud = gas.current;
    if (!cloud) return;
    const face = place + crown;
    cloud.scale.y = Math.max(head - face, 1e-4);
    cloud.position.x = (head + face) / 2;
    const material = cloud.material as MeshStandardMaterial;
    const { color, opacity } = GAS[strokeAt(angle)];
    material.color.set(color);
    material.emissive.set(color);
    material.emissiveIntensity = flame * 1.2;
    material.opacity = opacity;
  });

  const valve = (ref: typeof intake, z: number, color: string) => (
    <group ref={ref} position={[head, 0, z]}>
      <mesh rotation={ALONG_X}>
        <cylinderGeometry args={[bore * 0.3, bore * 0.36, bore * 0.09, 20]} />
        <Steel color={color} />
      </mesh>
      <mesh rotation={ALONG_X} position={[bore * 0.55, 0, 0]}>
        <cylinderGeometry args={[bore * 0.06, bore * 0.06, bore * 1.1, 10]} />
        <Steel color={color} />
      </mesh>
    </group>
  );

  return (
    <FollowPiece id={entity.id} runtime={runtime}>
      <group ref={web}>
        {/* Un disco a cada lado del codo, con su contrapeso. */}
        {[-1, 1].map((side) => (
          <group key={side} position={[0, side * thick, 0]}>
            <mesh castShadow>
              <cylinderGeometry args={[crank * 0.6, crank * 0.6, thick * 0.5, 24]} />
              <Steel />
            </mesh>
            <mesh position={[crank * 0.5, 0, 0]}>
              <boxGeometry args={[crank * 1.3, thick * 0.5, crank * 0.6]} />
              <Steel />
            </mesh>
            <mesh position={[crank * -0.75, 0, 0]}>
              <boxGeometry args={[crank * 0.7, thick * 0.5, crank * 1.3]} />
              <Steel color="#868f94" />
            </mesh>
          </group>
        ))}
        <mesh position={[crank, 0, 0]}>
          <cylinderGeometry args={[crank * 0.2, crank * 0.2, thick * 2.4, 16]} />
          <Steel color="#ff7a1a" />
        </mesh>
      </group>
      <group ref={link}>
        <mesh position={[rod / 2, 0, 0]} castShadow>
          <boxGeometry args={[rod, thick * 0.6, crank * 0.3]} />
          <Steel color="#e0a13c" />
        </mesh>
        {[0, rod].map((x) => (
          <mesh key={x} position={[x, 0, 0]}>
            <cylinderGeometry args={[crank * 0.32, crank * 0.32, thick * 0.9, 20]} />
            <Steel color="#e0a13c" />
          </mesh>
        ))}
      </group>
      <group ref={piston}>
        <mesh rotation={ALONG_X} position={[crown * 0.35, 0, 0]} castShadow>
          <cylinderGeometry args={[bore * 0.97, bore * 0.97, crown * 1.3, 32]} />
          <Steel color="#dfe5e7" />
        </mesh>
        {[0.55, 0.8].map((at) => (
          <mesh key={at} rotation={ALONG_X} position={[crown * at, 0, 0]}>
            <cylinderGeometry args={[bore * 0.985, bore * 0.985, crown * 0.08, 32]} />
            <Steel color="#3a4246" />
          </mesh>
        ))}
      </group>
      {/* Punteado y no transparente: así se dibuja antes que el metacrilato, que si no lo tapa. */}
      <mesh ref={gas} rotation={ALONG_X}>
        <cylinderGeometry args={[bore * 0.96, bore * 0.96, 1, 28]} />
        <meshStandardMaterial alphaHash />
      </mesh>
      {valve(intake, bore * -0.45, '#58a6ff')}
      {valve(exhaust, bore * 0.45, '#8b8f91')}
      <mesh ref={spark} position={[head - bore * 0.05, 0, 0]} visible={false}>
        <sphereGeometry args={[bore * 0.16, 12, 10]} />
        <meshBasicMaterial color="#fffbe0" toneMapped={false} />
      </mesh>
    </FollowPiece>
  );
}
