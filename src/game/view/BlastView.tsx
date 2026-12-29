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
import { floorUnder } from '@/game/level/zones';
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
const PETROL = '#ff8a2a';
/** s que dura una bola de fuego de gasolina. */
const FIREBALL = 0.9;
/** Borbotones de una bola de fuego, y dónde sale cada uno, en radios. */
const PUFFS = Array.from({ length: 34 }, (_, i) => {
  const [turn, height] = [i * 2.4, 1 - (2 * (i + 0.5)) / 34];
  const [out, wide] = [0.3 + ((i * 7) % 10) * 0.045, Math.sqrt(1 - height ** 2)];
  return {
    at: [Math.cos(turn) * wide * out, height * out, Math.sin(turn) * wide * out] as const,
    size: 0.26 + ((i * 3) % 7) * 0.03,
    color: ['#ffd070', '#ff9a35', '#ff6a1a', '#e0420c'][Math.min(3, Math.floor((out - 0.3) * 9))]!,
  };
});
const random = (most: number) => (Math.random() - 0.5) * 2 * most;

/** Fogonazos, salpicaduras, trozos de vidrio y humo de lo que estalla. */
export function BlastView({ runtime }: { runtime: GameRuntime }) {
  const bitsRef = useRef<InstancedMesh>(null);
  const smokeRef = useRef<InstancedMesh>(null);
  const flashRef = useRef<Mesh>(null);
  const lightRef = useRef<PointLight>(null);
  const fireRef = useRef<InstancedMesh>(null);
  const bits = useRef<Bit[]>([]);
  const told = useRef(-Infinity);
  const flash = useRef({ age: Infinity, radius: 0, lasts: FLASH, fiery: false });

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
    const isPetrol = bang.kind === 'petrol';
    if (bang.kind === 'metal' || bang.kind === 'hydrogen' || bang.kind === 'charge' || isPetrol) {
      sound.blast(near(HEARD * (0.5 + strength / 2)), Math.min(1, strength / 7));
      flash.current = isPetrol
        ? { age: 0, radius: bang.size / 1.6, lasts: FIREBALL, fiery: true }
        : { age: 0, radius: 0.12 * strength + 0.1, lasts: FLASH, fiery: false };
      const blaze = isPetrol ? PETROL : HYDROGEN;
      const color = bang.metal ? FLAME_COLORS[bang.metal]!.color : blaze;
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
        color: isPetrol ? '#2b2624' : '#c9ced1',
        grows: isPetrol ? 4 : 2,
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
    } else if (bang.water)
      say(`${entity.name}: ¡agua sobre gasolina! La ha lanzado ardiendo. Con gasolina, CO₂.`);
    else if (isPetrol)
      say(
        getPart(entity.type).engine
          ? `${entity.name}: ha reventado su depósito. Repáralo y ponle gasolina.`
          : `${entity.name}: ha reventado. ¡Aparta lo que pueda arder!`,
      );
    else if (bang.kind === 'out') say(`${entity.name}: apagado.`);
    else if (bang.kind === 'charred')
      say(`${entity.name}: se ha quemado por dentro. Se puede reparar.`);
    else if (bang.kind === 'embers')
      say(
        `${entity.name}: apagado, pero le quedan brasas y puede volver a arder. El agua las enfría.`,
      );
    else if (bang.kind === 'rocket')
      say(`${entity.name}: lo ha encendido el fuego. Ya no se puede apagar hasta que se acabe.`);
    else if (bang.kind === 'charge') say('La carga ha explotado: ¡bum!');
    else if (bang.kind === 'hydrogen') say('El hidrógeno del globo ha explotado: ¡bum!');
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
    const glow = Math.max(0, 1 - current.age / current.lasts);
    ball.visible = glow > 0 && !current.fiery;
    ball.scale.setScalar(Math.max(current.radius * (1.6 - glow * 0.9), 1e-4));
    (ball.material as MeshBasicMaterial).opacity = glow;
    const fire = fireRef.current;
    if (fire) {
      fire.visible = glow > 0 && current.fiery;
      // Crece de golpe y luego sube, apagándose.
      const grown = current.radius * 1.6 * (1 - glow ** 4 * 0.8);
      for (const [i, { at, size, color }] of fire.visible ? PUFFS.entries() : []) {
        const [x, y, z] = at;
        holder.position.copy(ball.position);
        holder.position.x += x * grown;
        holder.position.y += (y + (1 - glow) * 0.5) * grown;
        holder.position.z += z * grown;
        holder.rotation.set(i, i * 2, 0);
        holder.scale.setScalar(size * grown * (0.6 + glow * 0.6));
        holder.updateMatrix();
        fire.setMatrixAt(i, holder.matrix);
        fire.setColorAt(i, paint.set(color));
      }
      (fire.material as MeshBasicMaterial).opacity = Math.min(1, glow * 1.6) * 0.45;
      fire.instanceMatrix.needsUpdate = true;
      if (fire.instanceColor) fire.instanceColor.needsUpdate = true;
    }
    light.intensity = glow * current.radius * 120;

    bits.current = bits.current.filter((bit) => (bit.age += dt) < bit.life);
    let [solid, cloudy] = [0, 0];
    bits.current.forEach((bit, i) => {
      bit.speed.y -= GRAVITY * bit.weight * dt;
      if (bit.weight < 0) bit.speed.multiplyScalar(1 - 1.8 * dt);
      bit.at.addScaledVector(bit.speed, dt);
      const floor = bit.weight > 0 ? floorUnder([bit.at.x, bit.at.y, bit.at.z]) + 0.01 : 0;
      if (bit.weight > 0 && bit.at.y < floor) {
        bit.at.y = floor;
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
      <instancedMesh
        ref={fireRef}
        args={[undefined, undefined, PUFFS.length]}
        visible={false}
        frustumCulled={false}
      >
        <sphereGeometry args={[1, 16, 12]} />
        <meshBasicMaterial transparent depthWrite={false} toneMapped={false} />
      </instancedMesh>
      <pointLight ref={lightRef} intensity={0} distance={14} decay={2} />
    </>
  );
}
