import { useFrame } from '@react-three/fiber';
import { useRef, type ReactNode, type Ref } from 'react';
import { DoubleSide, Euler, Quaternion, Vector3, type Group } from 'three';
import { dampFactor, lerp } from '@/core/math';
import { PLAYER } from '@/game/player/Player';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { chasedBy } from '@/state/sled';
import { useSessionStore } from '@/state/sessionStore';
import { shortest } from '@/systems/flight/aim';
import { JUMPING, SITTING, strideAt } from './stride';
import { seesBody } from './thirdPerson';

/** Colores de quien juega. */
const LOOK = {
  skin: '#d6a27e',
  hair: '#3a2a20',
  coat: '#eef1f0',
  shirt: '#0d6466',
  trousers: '#39434a',
  shoes: '#20262a',
} as const;

/** m: caderas y rodillas sobre el suelo, hombros sobre la cadera, y del asiento a los ojos. */
const HIPS = 0.88;
const THIGH = 0.43;
const SHOULDERS = 0.5;
const UPPER_ARM = 0.29;
const SEATED = 0.68;
/** m que avanza en un ciclo de dos pasos: andando y corriendo. */
const STRIDE = 1.7;
/** 1/s con lo que se vuelve hacia donde anda, y con lo que cambia de postura. */
const TURNS = 10;
const EASES = 12;

const facing = new Quaternion();
const seated = new Vector3();
const flat = new Euler();

function Limb({
  radius,
  long,
  color,
  y = 0,
}: {
  radius: number;
  long: number;
  color: string;
  y?: number;
}) {
  return (
    <mesh position={[0, y - long / 2, 0]}>
      <capsuleGeometry args={[radius, long - radius, 4, 12]} />
      <meshStandardMaterial color={color} roughness={0.85} />
    </mesh>
  );
}

/** Articulación: lo que cuelga de ella gira con ella. */
function Joint({
  at,
  joint,
  children,
}: {
  at: readonly [number, number, number];
  joint: Ref<Group>;
  children: ReactNode;
}) {
  return (
    <group position={[...at]} ref={joint}>
      {children}
    </group>
  );
}

function Head() {
  return (
    <group position={[0, SHOULDERS + 0.21, 0]}>
      <mesh position={[0, -0.12, 0]}>
        <cylinderGeometry args={[0.05, 0.055, 0.12, 14]} />
        <meshStandardMaterial color={LOOK.skin} roughness={0.7} />
      </mesh>
      <mesh scale={[0.092, 0.122, 0.105]}>
        <sphereGeometry args={[1, 24, 18]} />
        <meshStandardMaterial color={LOOK.skin} roughness={0.7} />
      </mesh>
      {/* Pelo: media esfera, algo echada hacia atrás. */}
      <mesh position={[0, 0.02, 0.012]} rotation={[0.35, 0, 0]} scale={[0.101, 0.118, 0.114]}>
        <sphereGeometry args={[1, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
        <meshStandardMaterial color={LOOK.hair} roughness={0.95} side={DoubleSide} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.035, 0.012, -0.095]}>
          <sphereGeometry args={[0.011, 10, 8]} />
          <meshStandardMaterial color="#1b1f22" roughness={0.3} />
        </mesh>
      ))}
      <mesh position={[0, -0.018, -0.108]}>
        <sphereGeometry args={[0.014, 10, 8]} />
        <meshStandardMaterial color={LOOK.skin} roughness={0.7} />
      </mesh>
    </group>
  );
}

/** Quien juega, visto desde fuera: en tercera persona, o si la cámara sigue a un dron o a una vagoneta. */
export function AvatarView({ runtime }: { runtime: GameRuntime }) {
  const body = useRef<Group>(null);
  const trunk = useRef<Group>(null);
  const shadow = useRef<Group>(null);
  const thighs = useRef<(Group | null)[]>([]);
  const knees = useRef<(Group | null)[]>([]);
  const arms = useRef<(Group | null)[]>([]);
  const elbows = useRef<(Group | null)[]>([]);
  const motion = useRef({ at: new Vector3(), yaw: 0, phase: 0, speed: 0, floor: 0 });

  useFrame(({ camera }, delta) => {
    const { current: root } = body;
    if (!root || !trunk.current || !shadow.current) return;
    const isApart = runtime.piloting !== null || chasedBy(runtime) !== null;
    root.visible = useSessionStore.getState().mode === 'explore' && (seesBody() || isApart);
    const { seat, eye } = runtime;
    const now = motion.current;
    const [x, y, z] = eye;
    const feet = y - PLAYER.eyeHeight;
    const [dx, dz] = [x - now.at.x, z - now.at.z];
    const moved = Math.hypot(dx, dz);
    now.at.set(x, y, z);
    // De un salto así no se llega andando: es un viaje.
    const pace = delta > 0 && moved < 1 ? moved / delta : 0;
    now.speed = lerp(now.speed, pace, dampFactor(EASES, delta));
    now.phase += ((moved < 1 ? moved : 0) / STRIDE) * Math.PI * 2;
    if (runtime.standing) now.floor = feet;
    shadow.current.visible = root.visible && !seat;
    if (!root.visible) {
      // Al salir de sí mismo, se ve de espaldas.
      now.yaw = flat.setFromQuaternion(camera.quaternion, 'YXZ').y;
      return;
    }
    let posture = SITTING;
    if (seat) {
      facing.set(...seat.rotation);
      root.quaternion.copy(facing);
      root.position.set(...seat.position);
      root.position.addScaledVector(seated.set(0, 1, 0).applyQuaternion(facing), -SEATED - HIPS);
    } else {
      if (now.speed > 0.4 && moved > 0) {
        const wanted = Math.atan2(-dx, -dz);
        now.yaw += shortest(wanted - now.yaw) * dampFactor(TURNS, delta);
      }
      root.rotation.set(0, now.yaw, 0);
      root.position.set(x, feet, z);
      posture = runtime.standing ? strideAt(now.phase, now.speed) : JUMPING;
      shadow.current.position.set(x, now.floor + 0.012, z);
    }
    const part = dampFactor(EASES * 1.5, delta);
    const bend = (group: Group | null | undefined, angle: number) => {
      if (group) group.rotation.x = lerp(group.rotation.x, angle, part);
    };
    for (const i of [0, 1] as const) {
      bend(thighs.current[i], posture.thighs[i]);
      bend(knees.current[i], -posture.knees[i]);
      bend(arms.current[i], posture.arms[i]);
      bend(elbows.current[i], posture.elbows);
    }
    bend(trunk.current, -posture.lean);
  });

  const sides = [-1, 1] as const;
  return (
    <>
      <group ref={body} visible={false}>
        <group position={[0, HIPS, 0]}>
          {sides.map((side, i) => (
            <Joint
              key={side}
              at={[side * 0.095, 0, 0]}
              joint={(group) => void (thighs.current[i] = group)}
            >
              <Limb radius={0.078} long={THIGH} color={LOOK.trousers} />
              <Joint at={[0, -THIGH, 0]} joint={(group) => void (knees.current[i] = group)}>
                <Limb radius={0.06} long={0.4} color={LOOK.trousers} />
                <mesh position={[0, -0.41, -0.045]} scale={[0.055, 0.042, 0.13]}>
                  <sphereGeometry args={[1, 16, 12]} />
                  <meshStandardMaterial color={LOOK.shoes} roughness={0.7} />
                </mesh>
              </Joint>
            </Joint>
          ))}
          <group ref={trunk}>
            <mesh position={[0, SHOULDERS / 2, 0]} scale={[1, 1, 0.66]}>
              <capsuleGeometry args={[0.175, 0.24, 6, 20]} />
              <meshStandardMaterial color={LOOK.coat} roughness={0.9} />
            </mesh>
            {/* Hombros. */}
            <mesh position={[0, SHOULDERS - 0.07, 0]} rotation={[0, 0, Math.PI / 2]}>
              <capsuleGeometry args={[0.062, 0.36, 6, 16]} />
              <meshStandardMaterial color={LOOK.coat} roughness={0.9} />
            </mesh>
            {/* La camisa asoma por el cuello de la bata. */}
            <mesh
              position={[0, SHOULDERS - 0.13, -0.098]}
              rotation={[0, 0, Math.PI]}
              scale={[1, 1, 0.4]}
            >
              <coneGeometry args={[0.055, 0.2, 3]} />
              <meshStandardMaterial color={LOOK.shirt} roughness={0.9} />
            </mesh>
            {/* Faldón de la bata. */}
            <mesh position={[0, -0.05, 0.01]} scale={[1, 1, 0.72]}>
              <cylinderGeometry
                args={[0.172, 0.2, 0.28, 20, 1, true, Math.PI + 0.25, Math.PI * 2 - 0.5]}
              />
              <meshStandardMaterial color={LOOK.coat} roughness={0.9} side={DoubleSide} />
            </mesh>
            {sides.map((side, i) => (
              <Joint
                key={side}
                at={[side * 0.2, SHOULDERS - 0.07, 0]}
                joint={(group) => void (arms.current[i] = group)}
              >
                <Limb radius={0.055} long={UPPER_ARM} color={LOOK.coat} y={0.03} />
                <Joint
                  at={[0, -UPPER_ARM + 0.03, 0]}
                  joint={(group) => void (elbows.current[i] = group)}
                >
                  <Limb radius={0.045} long={0.24} color={LOOK.coat} />
                  <mesh position={[0, -0.27, 0]} scale={[0.036, 0.055, 0.045]}>
                    <sphereGeometry args={[1, 14, 10]} />
                    <meshStandardMaterial color={LOOK.skin} roughness={0.7} />
                  </mesh>
                </Joint>
              </Joint>
            ))}
            <Head />
          </group>
        </group>
      </group>
      {/* Sombra a sus pies: las de verdad solo se recalculan cuando se mueve una máquina. */}
      <group ref={shadow} visible={false}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.26, 24]} />
          <meshBasicMaterial color="#000000" transparent opacity={0.28} depthWrite={false} />
        </mesh>
      </group>
    </>
  );
}
