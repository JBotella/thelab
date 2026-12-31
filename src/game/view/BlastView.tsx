import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Color, Object3D, Vector3, type InstancedMesh, type PointLight } from 'three';
import { sound } from '@/engine/audio/SoundEngine';
import { effects } from '@/engine/rendering/effects';
import { getPart } from '@/entities/registry';
import { floorUnder } from '@/game/level/zones';
import type { Bang, GameRuntime } from '@/game/runtime/GameRuntime';
import { useSessionStore } from '@/state/sessionStore';
import { heardAt } from './heardAt';
import { useWorldStore } from '@/state/worldStore';
import { ELEMENTS, FLAME_COLORS } from '@/systems/chemistry/elements';

const BITS = 420;
const GRAVITY = 9.81;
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
  /** Una chispa: se estira al correr. */
  readonly spark?: true;
  age: number;
}

const HYDROGEN = '#ffb060';
const PETROL = '#ff8a2a';
/** s que dura una bola de fuego de gasolina. */
const FIREBALL = 1.5;
/** Una nube de fuego que se enfría y se queda en humo. */
interface Billow {
  readonly at: Vector3;
  readonly speed: Vector3;
  readonly size: number;
  readonly life: number;
  readonly seed: number;
  /** El color con el que arde y el del humo que deja; sin fuego, es polvo desde el principio. */
  readonly fire: Color | null;
  readonly smoke: Color;
  readonly opacity: number;
  age: number;
}
const BILLOWS = 260;
const [WHITE, DUST, PALE, SOOT] = ['#fff1d8', '#9c948a', '#b9bcbd', '#26211f'].map(
  (name) => new Color(name),
) as [Color, Color, Color, Color];
const way = new Vector3();
const random = (most: number) => (Math.random() - 0.5) * 2 * most;

/** Fogonazos, salpicaduras, trozos de vidrio y humo de lo que estalla. */
export function BlastView({ runtime }: { runtime: GameRuntime }) {
  const bitsRef = useRef<InstancedMesh>(null);
  const lightRef = useRef<PointLight>(null);
  const bits = useRef<Bit[]>([]);
  const billows = useRef<Billow[]>([]);
  const told = useRef(-Infinity);
  const flash = useRef({ age: Infinity, radius: 0, lasts: FLASH, at: new Vector3() });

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

  /** La bola de fuego, que sale deprisa, se frena, sube y se queda en humo. */
  const throwFire = (point: Vector3, radius: number, lasts: number, fire: Color, smoke: Color) => {
    const count = radius > 0.8 ? 46 : 30;
    for (let i = 0; i < count; i++) {
      const speed = new Vector3(random(1), random(1), random(1)).normalize();
      speed.multiplyScalar(radius * (1.5 + Math.random() * 4.5));
      speed.y = Math.abs(speed.y) * 0.9 + radius * 0.4;
      billows.current.push({
        at: point.clone(),
        speed,
        size: radius * (0.42 + Math.random() * 0.3),
        life: lasts * (1.2 + Math.random() * 1.6),
        seed: Math.random(),
        fire,
        smoke,
        opacity: 0.75,
        age: 0,
      });
    }
  };
  /** El polvo que la onda levanta del suelo, en un anillo. */
  const throwDust = (point: Vector3, radius: number) => {
    const floor = floorUnder([point.x, point.y, point.z]);
    if (point.y - floor > radius * 3) return;
    for (let i = 0; i < 26; i++) {
      const turn = ((i + Math.random()) / 26) * Math.PI * 2;
      const pace = radius * (7 + Math.random() * 3);
      billows.current.push({
        at: new Vector3(point.x, floor + radius * 0.15, point.z),
        speed: new Vector3(Math.cos(turn) * pace, radius * 0.3, Math.sin(turn) * pace),
        size: radius * (0.3 + Math.random() * 0.2),
        life: 1.4 + Math.random() * 0.8,
        seed: Math.random(),
        fire: null,
        smoke: DUST,
        opacity: 0.4,
        age: 0,
      });
    }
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
      sound.explode(
        Math.min(1, strength / 7),
        isPetrol || bang.kind === 'hydrogen' ? 'fireball' : 'detonation',
        heardAt(bang.point, ear.toArray()),
      );
      const radius = isPetrol ? bang.size / 1.6 : 0.12 * strength + 0.1;
      const lasts = isPetrol ? FIREBALL : FLASH;
      flash.current = { age: 0, radius, lasts, at: new Vector3(...bang.point) };
      const color = bang.metal
        ? FLAME_COLORS[bang.metal]!.color
        : bang.kind === 'hydrogen'
          ? HYDROGEN
          : PETROL;
      const fire = new Color(color);
      if (lightRef.current) {
        lightRef.current.color.copy(fire);
        lightRef.current.position.set(...bang.point);
      }
      throwFire(flash.current.at, radius, isPetrol ? 1.1 : 0.55, fire, isPetrol ? SOOT : PALE);
      if (bang.kind === 'charge' || isPetrol) throwDust(flash.current.at, radius);
      if (billows.current.length > BILLOWS)
        billows.current.splice(0, billows.current.length - BILLOWS);
      const spark = () => ({
        size: 0.005 + strength * 0.0012,
        life: 0.5 + Math.random() * 0.8,
        weight: 0.6,
        color,
        grows: 0,
        spark: true as const,
      });
      throwBits(bang, 60, spark, 4 + strength * 2, 1);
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
    const [mesh, light] = [bitsRef.current, lightRef.current];
    if (!mesh || !light) return;
    const dt = Math.min(delta, 0.05);
    const { current } = flash;
    current.age += dt;
    const glow = Math.max(0, 1 - current.age / current.lasts);
    // El primer instante es blanco y lo tapa todo.
    const burst = Math.max(0, 1 - current.age / 0.11);
    if (burst > 0)
      effects.puff(current.at, current.radius * (2.6 - burst * 1.2), {
        color: WHITE,
        opacity: burst,
        glow: 1,
      });
    billows.current = billows.current.filter((one) => (one.age += dt) < one.life);
    for (const { at, speed, size, life, seed, fire, smoke, opacity, age } of billows.current) {
      const done = age / life;
      speed.multiplyScalar(Math.exp(-5.5 * dt));
      at.addScaledVector(speed, dt);
      at.y += (fire ? 0.35 : 0.08) * size * dt * 3;
      // Arde al principio y se va apagando; el humo que deja es lo último en deshacerse.
      const heat = fire ? Math.max(0, 1 - done / 0.5) : 0;
      const shown = fire ? paint.copy(smoke).lerp(fire, Math.min(1, heat * 3)) : smoke;
      effects.puff(at, size * (0.6 + 1.5 * (1 - Math.exp(-done * 4))), {
        color: shown,
        opacity: opacity * Math.min(1, age * 25) * (1 - done) ** 0.8,
        glow: Math.min(1, heat * 1.8),
        worn: done * 0.9,
        seed,
      });
    }
    light.intensity = glow * current.radius * 120;

    bits.current = bits.current.filter((bit) => (bit.age += dt) < bit.life);
    let solid = 0;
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
      if (bit.weight < 0) {
        const done = 1 - left;
        effects.puff(bit.at, bit.size * (1.4 + bit.grows * done * 1.6), {
          color: paint.set(bit.color),
          opacity: 0.5 * left,
          worn: done,
          seed: (i * 0.37) % 1,
        });
        return;
      }
      if (bit.spark) {
        way.copy(bit.speed).multiplyScalar(0.022);
        way.y += 0.004;
        effects.streak(bit.at, way, bit.size, { color: paint.set(bit.color), opacity: left });
        return;
      }
      holder.position.copy(bit.at);
      holder.rotation.set(i, bit.speed.x === 0 ? i : i + bit.age * 9, i * 2);
      const size = bit.size * (1 + bit.grows * (1 - left)) * Math.min(1, left * 3);
      holder.scale.setScalar(size);
      holder.updateMatrix();
      mesh.setMatrixAt(solid, holder.matrix);
      mesh.setColorAt(solid++, paint.set(bit.color));
    });
    mesh.count = solid;
    mesh.visible = solid > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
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
      <pointLight ref={lightRef} intensity={0} distance={14} decay={2} />
    </>
  );
}
