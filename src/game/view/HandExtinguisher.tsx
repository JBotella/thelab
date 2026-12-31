import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Color, Object3D, Vector3, type Group, type InstancedMesh } from 'three';
import { effects } from '@/engine/rendering/effects';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { isExploring, useSessionStore } from '@/state/sessionStore';
import { extinguisherOf } from '@/systems/thermal/extinguisher';

const DROPS = 90;
/** Cómo sale cada uno: m/s, m de cada gota, lo que crece, lo que se abre y lo que cae. */
const JETS = {
  co2: { speed: 7, size: 0.022, grows: 6, spread: 0.13, falls: 0, color: '#ffffff', opacity: 0.2 },
  water: {
    speed: 9,
    size: 0.009,
    grows: 0.6,
    spread: 0.035,
    falls: 2,
    color: '#a9d8ee',
    opacity: 0.65,
  },
} as const;

const ahead = new Vector3();
const right = new Vector3();
const holder = new Object3D();
const SNOW = new Color('#f4f9fb');

interface Drop {
  readonly at: Vector3;
  readonly speed: Vector3;
  age: number;
  readonly life: number;
}

/** El extintor que se lleva en la mano: echa su chorro mientras se mantiene el botón del ratón. */
export function HandExtinguisher({ runtime }: { runtime: GameRuntime }) {
  const params = useSessionStore((state) => state.extinguisher);
  const model = useMemo(
    () => params && extinguisherOf({ type: 'chemistry.extinguisher', params }),
    [params],
  );
  const hand = useRef<Group>(null);
  const horn = useRef<Group>(null);
  const cloud = useRef<InstancedMesh>(null);
  const drops = useRef<Drop[]>([]);
  const pressed = useRef(false);

  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      if (event.button === 0 && isExploring(useSessionStore.getState())) pressed.current = true;
    };
    const letGo = () => (pressed.current = false);
    window.addEventListener('mousedown', onDown);
    window.addEventListener('mouseup', letGo);
    // Al cambiar de ventana no llega el botón soltado.
    window.addEventListener('blur', letGo);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('mouseup', letGo);
      window.removeEventListener('blur', letGo);
      runtime.aimExtinguisher(null);
    };
  }, [runtime]);

  useFrame(({ camera }, delta) => {
    const [bottle, mouth, mesh] = [hand.current, horn.current, cloud.current];
    if (!model || !bottle || !mouth || !mesh) return runtime.aimExtinguisher(null);
    const session = useSessionStore.getState();
    // Con las pinzas o un vaso en la mano, espera.
    const isBusy = runtime.carrying || runtime.holding || runtime.atControls;
    const isAiming = isExploring(session) && !session.dash && !isBusy;
    bottle.visible = isAiming;
    if (isAiming) {
      camera.getWorldDirection(ahead);
      right.crossVectors(ahead, camera.up).normalize();
      runtime.aimExtinguisher(model, camera.position.toArray(), ahead.toArray(), pressed.current);
      bottle.position.copy(camera.position).addScaledVector(ahead, 0.55);
      bottle.position.addScaledVector(right, 0.27);
      bottle.position.y -= 0.2;
      bottle.quaternion.copy(camera.quaternion);
      bottle.updateMatrixWorld();
    } else {
      runtime.aimExtinguisher(null);
    }

    const jet = JETS[model.agent];
    const dt = Math.min(delta, 0.05);
    const spray = runtime.spray;
    if (spray) {
      const from = mouth.getWorldPosition(new Vector3());
      const goal = new Vector3(...spray.to).sub(from);
      const away = goal.length();
      goal.normalize();
      const count = Math.max(1, Math.round((DROPS * dt * jet.speed) / Math.max(away, 0.5)));
      for (let i = 0; i < count; i++) {
        const stray = () => (Math.random() - 0.5) * 2 * jet.spread;
        const speed = goal.clone().add(new Vector3(stray(), stray(), stray()));
        speed.multiplyScalar(jet.speed * (0.8 + Math.random() * 0.3));
        drops.current.push({ at: from.clone(), speed, age: 0, life: (away / jet.speed) * 1.1 });
      }
      if (drops.current.length > DROPS) drops.current.splice(0, drops.current.length - DROPS);
    }
    drops.current = drops.current.filter((drop) => (drop.age += dt) < drop.life);
    drops.current.forEach((drop, i) => {
      drop.speed.y -= jet.falls * dt;
      drop.at.addScaledVector(drop.speed, dt);
      if (model.agent === 'co2') {
        const done = drop.age / drop.life;
        effects.puff(drop.at, jet.size * (1.2 + done * jet.grows * 1.4), {
          color: SNOW,
          opacity: 0.55 * (1 - done) ** 0.7,
          worn: done * 0.8,
          seed: (drop.life * 91 + i * 0.13) % 1,
        });
        return;
      }
      holder.position.copy(drop.at);
      holder.scale.setScalar(jet.size * (1 + (drop.age / drop.life) * jet.grows));
      holder.updateMatrix();
      mesh.setMatrixAt(i, holder.matrix);
    });
    mesh.count = model.agent === 'co2' ? 0 : drops.current.length;
    mesh.visible = mesh.count > 0;
    mesh.instanceMatrix.needsUpdate = true;
  });

  if (!model) return null;
  const jet = JETS[model.agent];
  const dark = <meshStandardMaterial color="#22282b" roughness={0.5} />;
  const isGas = model.agent === 'co2';
  return (
    <>
      <group ref={hand} visible={false}>
        <mesh position={[0, -0.09, 0]}>
          <cylinderGeometry args={[0.05, 0.05, 0.22, 24]} />
          <meshStandardMaterial color="#c8201c" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.02, 0]} scale={[1, 0.6, 1]}>
          <sphereGeometry args={[0.05, 24, 12]} />
          <meshStandardMaterial color="#c8201c" roughness={0.35} />
        </mesh>
        <mesh position={[0, -0.08, 0]}>
          <cylinderGeometry args={[0.0506, 0.0506, 0.07, 24]} />
          <meshStandardMaterial color={isGas ? '#22282b' : '#e9eef0'} roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.06, 0.01]}>
          <boxGeometry args={[0.022, 0.03, 0.09]} />
          {dark}
        </mesh>
        <mesh position={[-0.03, 0.055, -0.06]} rotation={[Math.PI / 2, 0, 0.25]}>
          <cylinderGeometry args={[isGas ? 0.012 : 0.007, isGas ? 0.03 : 0.007, 0.1, 18]} />
          {dark}
        </mesh>
        <group ref={horn} position={[-0.045, 0.055, -0.115]} />
      </group>
      <instancedMesh
        key={model.agent}
        ref={cloud}
        args={[undefined, undefined, DROPS]}
        visible={false}
        frustumCulled={false}
      >
        <sphereGeometry args={[1, 10, 8]} />
        <meshLambertMaterial
          color={jet.color}
          transparent
          opacity={jet.opacity}
          depthWrite={false}
        />
      </instancedMesh>
    </>
  );
}
