import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { AdditiveBlending, type Group, type Mesh, type MeshStandardMaterial } from 'three';
import type { Vec3 } from '@/core/math';
import { sound } from '@/engine/audio/SoundEngine';
import { CANNON_PANE, CANNONS, watchesCannons, type CannonKind } from '@/game/level/cannons';
import { CALIBER } from '@/game/runtime/Cannons';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { readyCannons, useCannons } from '@/state/cannons';
import { isExploring, useSessionStore } from '@/state/sessionStore';
import { SLOW_MOTION } from '@/systems/apparatus/ballistics';
import { BARREL, COILS } from '@/systems/magnetism/launchers';
import { heardAt } from './heardAt';

const INTERVAL = 0.08;
const { from: FROM, to: TO, y: Y, lanes: LANES } = CANNONS;
/** m que vuela en lo que dura la cámara lenta. */
const REACH = 9;
/** s que se ve el fogonazo. */
const FLASH = 0.35;
const KINDS: readonly CannonKind[] = ['rail', 'coil'];
const GAP = BARREL / COILS.count;
const coilAt = (i: number) => FROM + (i + 0.5) * GAP;

/** Los proyectiles, las bobinas que se encienden al paso y el fogonazo del raíl. */
export function CannonsView({ runtime }: { runtime: GameRuntime }) {
  const slugs = useRef<Partial<Record<CannonKind, Mesh | null>>>({});
  const windings = useRef<(MeshStandardMaterial | null)[]>([]);
  const arc = useRef<Mesh>(null);
  const flash = useRef<Group>(null);
  const needle = useRef<Mesh>(null);
  const wait = useRef(0);
  const was = useRef({ rail: false, coil: false, hits: { rail: 0, coil: 0 }, since: Infinity });

  useFrame(({ camera }, delta) => {
    const { cannons } = runtime;
    const near = watchesCannons(runtime.eye);
    const shown = useCannons.getState();
    if (near !== shown.isNear) useCannons.setState({ isNear: near });
    if (near && !shown.isNear) readyCannons(runtime);
    wait.current += delta;
    if (near && wait.current > INTERVAL) {
      wait.current = 0;
      const { rail, coil } = cannons.barrels;
      const now = { which: cannons.which, energy: cannons.energy, stored: cannons.stored };
      const results = { rail: rail.result, coil: coil.result };
      const isSame = KINDS.every(
        (kind) =>
          shown[kind]?.end === results[kind]?.end && shown[kind]?.speed === results[kind]?.speed,
      );
      if (
        !isSame ||
        shown.which !== now.which ||
        shown.energy !== now.energy ||
        shown.stored !== now.stored
      )
        useCannons.setState({ ...now, ...(isSame ? {} : results) });
    }

    const session = useSessionStore.getState();
    const isHeard = isExploring(session) || session.mode === 'build';
    const ear = camera.position.toArray();
    const last = was.current;
    last.since += delta;
    for (const kind of KINDS) {
      const barrel = cannons.barrels[kind];
      const { inside, flight, launch } = barrel;
      const slug = slugs.current[kind];
      const place = heardAt([TO, Y, LANES[kind]], ear);
      const isFlying = flight !== null;
      if (isFlying && !last[kind]) {
        last.hits[kind] = 0;
        if (kind === 'rail') last.since = 0;
        if (isHeard) {
          // El raíl sale con chispazo y rompiendo el aire; las bobinas apenas suenan.
          if (kind === 'rail') sound.shot(6, launch!.speed, place);
          else sound.knock('latch', 0.9, 9, place);
        }
      }
      last[kind] = isFlying;
      if (!slug) continue;
      slug.visible = false;
      if (inside !== null && cannons.barrels[kind].age < 30) {
        slug.visible = true;
        slug.position.set(FROM + inside, Y, LANES[kind]);
      } else if (flight) {
        const flown = (flight.age / SLOW_MOTION) * REACH;
        const [{ at: start }] = flight.points as [(typeof flight.points)[number]];
        const end = flight.points.at(-1)!.at[0] - start[0];
        const hit = flight.hits[last.hits[kind]];
        if (hit && flown >= hit.metres) {
          last.hits[kind]++;
          const strength = Math.min(1, 0.3 + launch!.speed / 900);
          if (isHeard)
            sound.strike(
              hit.on === 'gel' || hit.on === 'soft' ? 'soft' : 'metal',
              strength / (1 + (place.away / 12) ** 2),
            );
        }
        slug.visible = flown < end;
        slug.position.set(start[0] + flown, Y, LANES[kind]);
      }
    }

    // Cada bobina luce mientras tira: la de delante del proyectil.
    const { inside } = cannons.barrels.coil;
    windings.current.forEach((one, i) => {
      if (!one) return;
      const ahead = inside === null ? Infinity : coilAt(i) - FROM - inside;
      const isPulling = cannons.barrels.coil.isBusy && ahead > -0.04 && ahead < GAP * 1.2;
      one.emissiveIntensity = isPulling ? 2.2 : 0;
    });
    // El arco, entre los raíles, justo detrás del proyectil.
    const run = cannons.barrels.rail;
    if (arc.current) {
      const isOn = run.inside !== null && run.isBusy;
      arc.current.visible = isOn;
      if (isOn) {
        arc.current.position.set(FROM + run.inside! - 0.03, Y, LANES.rail);
        arc.current.scale.setScalar(0.7 + 0.6 * Math.random());
      }
    }
    if (flash.current) {
      const share = last.since / FLASH;
      flash.current.visible = share < 1;
      flash.current.scale.set(0.5 + share * 2.4, 0.6 + share, 0.6 + share);
    }
    if (needle.current) {
      const share = cannons.energy > 0 ? cannons.stored / cannons.energy : 0;
      needle.current.scale.y = Math.max(0.001, share);
      needle.current.position.y = -0.3 + 0.3 * share;
    }
  });

  const gauge: Vec3 = [FROM - 0.55, Y + 1, 5.02];
  const { shape: pane, position: at } = CANNON_PANE;
  return (
    <>
      <mesh position={at} renderOrder={2}>
        <boxGeometry args={[pane.width, pane.height, pane.depth]} />
        <meshStandardMaterial
          color="#cfe9f2"
          transparent
          opacity={0.09}
          roughness={0.05}
          depthWrite={false}
        />
      </mesh>
      {KINDS.map((kind) => (
        <mesh
          key={kind}
          ref={(mesh) => void (slugs.current[kind] = mesh)}
          rotation={[0, 0, Math.PI / 2]}
          visible={false}
        >
          <cylinderGeometry args={[CALIBER / 2 + 0.008, CALIBER / 2 + 0.008, 0.07, 20]} />
          <meshStandardMaterial
            color={kind === 'rail' ? '#ffb36b' : '#e4ebee'}
            emissive={kind === 'rail' ? '#ff7a1a' : '#4a5a66'}
            emissiveIntensity={0.9}
            metalness={0.6}
            roughness={0.3}
          />
        </mesh>
      ))}
      <mesh position={[(FROM + TO) / 2, Y, LANES.coil]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.018, 0.018, BARREL, 24, 1, true]} />
        <meshStandardMaterial color="#dfe9ee" transparent opacity={0.35} depthWrite={false} />
      </mesh>
      {Array.from({ length: COILS.count }, (_, i) => (
        <mesh
          key={i}
          position={[coilAt(i), Y, LANES.coil]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
        >
          <cylinderGeometry args={[0.07, 0.07, COILS.long, 28]} />
          <meshStandardMaterial
            ref={(one) => void (windings.current[i] = one)}
            color="#b9692f"
            emissive="#6db4ff"
            emissiveIntensity={0}
            metalness={0.6}
            roughness={0.35}
          />
        </mesh>
      ))}
      <mesh ref={arc} visible={false}>
        <sphereGeometry args={[0.055, 16, 12]} />
        <meshBasicMaterial color="#e8dcff" toneMapped={false} />
      </mesh>
      <group ref={flash} position={[TO, Y, LANES.rail]} visible={false}>
        <mesh position={[0.18, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <coneGeometry args={[0.16, 0.4, 20, 1, true]} />
          <meshBasicMaterial
            color="#ffb45e"
            transparent
            opacity={0.75}
            blending={AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      </group>
      {/* Lo cargado que está el banco. */}
      <group position={gauge} rotation={[0, Math.PI, 0]}>
        <mesh>
          <boxGeometry args={[0.2, 0.68, 0.04]} />
          <meshStandardMaterial color="#1c2326" roughness={0.6} />
        </mesh>
        <mesh ref={needle} position={[0, -0.3, 0.025]}>
          <boxGeometry args={[0.12, 0.6, 0.012]} />
          <meshBasicMaterial color="#ffb02e" toneMapped={false} />
        </mesh>
      </group>
    </>
  );
}
