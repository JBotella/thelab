import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import {
  Color,
  Object3D,
  Vector3,
  type InstancedMesh,
  type Mesh,
  type MeshBasicMaterial,
  type PointLight,
} from 'three';
import { sound } from '@/engine/audio/SoundEngine';
import { getPart } from '@/entities/registry';
import type { Bang, GameRuntime } from '@/game/runtime/GameRuntime';
import { useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';
import { ELEMENTS, FLAME_COLORS } from '@/systems/chemistry/elements';

const BITS = 420;
const GRAVITY = 9.81;
/** m a los que una explosión se oye a la mitad, por cada raíz cúbica de kJ. */
const HEARD = 6;
/** s que dura el fogonazo. */
const FLASH = 0.35;
/** ms en los que no se da otro aviso. */
const TOLD = 1500;
const holder = new Object3D();
const paint = new Color();

interface Bit {
  readonly at: Vector3;
  readonly speed: Vector3;
  readonly size: number;
  readonly life: number;
  /** 1 cae como una piedra; negativo, sube como el humo. */
  readonly weight: number;
  readonly color: string;
  /** Una nube crece; un trozo, no. */
  readonly grows: number;
  age: number;
}

const HYDROGEN = '#ffb060';
const random = (most: number) => (Math.random() - 0.5) * 2 * most;

/** Fogonazos, salpicaduras, trozos de vidrio y humo de lo que estalla. */
export function BlastView({ runtime }: { runtime: GameRuntime }) {
  const bitsRef = useRef<InstancedMesh>(null);
  const smokeRef = useRef<InstancedMesh>(null);
  const flashRef = useRef<Mesh>(null);
  const lightRef = useRef<PointLight>(null);
  const bits = useRef<Bit[]>([]);
  const told = useRef(-Infinity);
  const flash = useRef({ age: Infinity, radius: 0 });

  const throwBits = (
    { point }: Bang,
    count: number,
    make: () => Omit<Bit, 'at' | 'speed' | 'age'>,
    fast: number,
    up: number,
  ) => {
    for (let i = 0; i < count; i++) {
      const speed = new Vector3(random(1), random(1), random(1)).normalize();
      speed.multiplyScalar(fast * (0.3 + Math.random() * 0.7));
      speed.y = Math.abs(speed.y) * up + (up > 1 ? fast * 0.3 : 0);
      bits.current.push({ ...make(), at: new Vector3(...point), speed, age: 0 });
    }
    if (bits.current.length > BITS) bits.current.splice(0, bits.current.length - BITS);
  };

  const show = (bang: Bang, ear: Vector3) => {
    const entity = useWorldStore.getState().world.entities[bang.id];
    if (!entity) return;
    const away = ear.distanceTo(holder.position.set(...bang.point));
    const strength = Math.cbrt(bang.energy);
    const near = (half: number) => 1 / (1 + (away / half) ** 2);
    /** Si varias cosas estallan a la vez, se cuenta la primera, que es la causa. */
    const say = (notice: string) => {
      if (performance.now() - told.current < TOLD) return;
      told.current = performance.now();
      useSessionStore.setState({ notice });
    };
    if (bang.kind === 'metal' || bang.kind === 'hydrogen') {
      sound.blast(near(HEARD * (0.5 + strength / 2)), Math.min(1, strength / 7));
      flash.current = { age: 0, radius: 0.12 * strength + 0.1 };
      const color = bang.metal ? FLAME_COLORS[bang.metal]!.color : HYDROGEN;
      if (lightRef.current) {
        lightRef.current.color.set(color);
        lightRef.current.position.set(...bang.point);
      }
      (flashRef.current?.material as MeshBasicMaterial | undefined)?.color.set(color);
      flashRef.current?.position.set(...bang.point);
      const spark = () => ({
        size: 0.008 + strength * 0.002,
        life: 0.9,
        weight: 0.6,
        color,
        grows: 0,
      });
      throwBits(bang, 50, spark, 2 + strength * 1.2, 1);
      const smoke = () => ({
        size: 0.05 + strength * 0.018,
        life: 1.6 + Math.random(),
        weight: -0.06,
        color: '#c9ced1',
        grows: 2,
      });
      throwBits(bang, 22, smoke, 0.9 + strength * 0.35, 1);
    }
    if (bang.kind === 'metal') {
      const drop = () => ({
        size: 0.012 + Math.random() * 0.014,
        life: 1.4,
        weight: 1,
        color: '#9fd2e6',
        grows: 0,
      });
      throwBits(bang, 110, drop, 2 + strength * 0.8, 1.4);
      const name =
        ELEMENTS.find(({ symbol }) => symbol === bang.metal)?.name.toLowerCase() ?? 'metal';
      say(`El ${name} ha explotado al tocar el agua: es demasiado de una vez.`);
    } else if (bang.kind === 'hydrogen') say('El hidrógeno del globo ha explotado: ¡bum!');
    else if (bang.kind === 'pop') {
      sound.pop(near(5));
      const [r, g, b] = getPart(entity.type).balloon!(entity.params).color;
      const color = `#${paint.setRGB(r, g, b, 'srgb').getHexString()}`;
      throwBits(
        bang,
        16,
        () => ({ size: bang.size * 0.12, life: 1, weight: 0.5, color, grows: 0 }),
        2.5,
        1,
      );
      say('¡Pum! El globo ha reventado.');
    } else if (bang.kind === 'shatter') {
      sound.shatter(near(6));
      const shard = () => ({
        size: bang.size * (0.05 + Math.random() * 0.09),
        life: 2.2,
        weight: 1,
        color: '#bfe3ea',
        grows: 0,
      });
      throwBits(bang, 60, shard, 3, 1);
      say(`${entity.name}: se ha roto.`);
    } else if (bang.kind === 'burnt') {
      const ash = () => ({ size: 0.03, life: 2, weight: -0.04, color: '#4a4644', grows: 2 });
      throwBits(bang, 24, ash, 0.5, 1);
      say(`${entity.name}: se ha quemado del todo. Al construir volverá a estar entero.`);
    }
  };

  useFrame(({ camera }, delta) => {
    for (const bang of runtime.takeBangs()) show(bang, camera.position);
    const [mesh, smoke, ball, light] = [
      bitsRef.current,
      smokeRef.current,
      flashRef.current,
      lightRef.current,
    ];
    if (!mesh || !smoke || !ball || !light) return;
    const dt = Math.min(delta, 0.05);
    const { current } = flash;
    current.age += dt;
    const glow = Math.max(0, 1 - current.age / FLASH);
    ball.visible = glow > 0;
    ball.scale.setScalar(Math.max(current.radius * (1.6 - glow * 0.9), 1e-4));
    (ball.material as MeshBasicMaterial).opacity = glow;
    light.intensity = glow * current.radius * 120;

    bits.current = bits.current.filter((bit) => (bit.age += dt) < bit.life);
    let [solid, cloudy] = [0, 0];
    bits.current.forEach((bit, i) => {
      bit.speed.y -= GRAVITY * bit.weight * dt;
      if (bit.weight < 0) bit.speed.multiplyScalar(1 - 1.8 * dt);
      bit.at.addScaledVector(bit.speed, dt);
      if (bit.weight > 0 && bit.at.y < 0.01) {
        bit.at.y = 0.01;
        bit.speed.set(0, 0, 0);
      }
      const left = 1 - bit.age / bit.life;
      holder.position.copy(bit.at);
      holder.rotation.set(i, bit.speed.x === 0 ? i : i + bit.age * 9, i * 2);
      const size = bit.size * (1 + bit.grows * (1 - left)) * Math.min(1, left * 3);
      holder.scale.setScalar(size);
      holder.updateMatrix();
      // El humo se difumina y los trozos no: cada uno tiene su malla.
      const [own, index] = bit.weight < 0 ? [smoke, cloudy++] : [mesh, solid++];
      own.setMatrixAt(index, holder.matrix);
      own.setColorAt(index, paint.set(bit.color));
    });
    for (const [own, count] of [
      [mesh, solid],
      [smoke, cloudy],
    ] as const) {
      own.count = count;
      own.visible = count > 0;
      own.instanceMatrix.needsUpdate = true;
      if (own.instanceColor) own.instanceColor.needsUpdate = true;
    }
  });

  return (
    <>
      <instancedMesh
        ref={bitsRef}
        args={[undefined, undefined, BITS]}
        visible={false}
        frustumCulled={false}
      >
        <octahedronGeometry args={[1, 1]} />
        <meshStandardMaterial roughness={0.4} transparent opacity={0.8} />
      </instancedMesh>
      <instancedMesh
        ref={smokeRef}
        args={[undefined, undefined, BITS]}
        visible={false}
        frustumCulled={false}
      >
        <sphereGeometry args={[1, 16, 12]} />
        <meshLambertMaterial transparent opacity={0.16} depthWrite={false} />
      </instancedMesh>
      <mesh ref={flashRef} visible={false}>
        <sphereGeometry args={[1, 20, 14]} />
        <meshBasicMaterial transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <pointLight ref={lightRef} intensity={0} distance={14} decay={2} />
    </>
  );
}
