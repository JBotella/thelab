import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Matrix4, type InstancedMesh, type Mesh } from 'three';
import { CELLAR } from '@/game/level/dimensions';
import { GAS_GUN_SCREEN } from '@/game/level/gasGun';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { SLOWED } from '@/game/runtime/rigs/GasGun';

const { x: X, y: Y, width: WIDTH, height: HEIGHT } = GAS_GUN_SCREEN;
/** Veces que se amplía, y dónde cae la primera chapa. */
const ZOOM = 7;
const START = -0.75;
const DUST = 260;
const matrix = new Matrix4();
const noise = (i: number) => Math.abs(Math.sin(i * 91.7 + 3.1) * 24634.6345) % 1;

/** El corte del blanco, ampliado y a cámara muy lenta. */
export function GasGunScreen({ runtime }: { runtime: GameRuntime }) {
  /** Las dos mitades de la primera chapa, y las dos de la segunda. */
  const halves = useRef<(Mesh | null)[]>([]);
  const ball = useRef<Mesh>(null);
  const crater = useRef<Mesh>(null);
  const dust = useRef<InstancedMesh>(null);
  const grains = useMemo(
    () =>
      Array.from({ length: DUST }, (_, i) => ({
        aside: (noise(i) * 2 - 1) * 0.42,
        fast: 0.55 + 0.45 * Math.sqrt(noise(i + 400)),
        size: 0.004 + 0.009 * noise(i + 800) ** 3,
      })),
    [],
  );

  useFrame(() => {
    const rig = runtime.rigs.gasGun;
    const { age, shot, ball: wide, target } = rig;
    const { bumper, gap = 0, wall } = target.shield;
    const speed = shot?.speed ?? 0;
    const gone = (age ?? 0) * SLOWED * speed;
    const isHit = rig.hasHit;
    const isHoled = shot?.hit.damage === 'holed';
    const isPast = isHit && gone >= gap;
    halves.current.forEach((half, i) => {
      if (!half) return;
      const isFront = i < 2;
      const thick = (isFront ? (bumper ?? 0) : wall) * ZOOM;
      half.visible = thick > 0;
      if (!half.visible) return;
      const isOpen = isFront ? isHit : isPast && isHoled;
      const hole = isOpen ? ((isFront ? 1.3 : 1.7) * wide * ZOOM) / 2 : 0;
      const high = HEIGHT / 2 - hole;
      half.scale.set(thick, high, 1);
      half.position.set(
        START + (isFront ? 0 : gap * ZOOM) + thick / 2,
        (i % 2 ? -1 : 1) * (hole + high / 2),
        0.006,
      );
    });
    if (crater.current) {
      const deep = (shot?.hit.crater ?? 0) * ZOOM;
      crater.current.visible = isHit && !isHoled && deep > 0;
      if (deep > 0) crater.current.scale.setScalar(deep);
    }
    if (ball.current) {
      // Por debajo de 3 km/s sigue entera detrás de la primera chapa.
      const isWhole = isHit && speed < 3000 && isHoled;
      const x = START + gone * ZOOM;
      ball.current.visible = shot !== null && (!isHit || isWhole) && Math.abs(x) < WIDTH / 2 - 0.05;
      ball.current.position.x = x;
      ball.current.scale.setScalar((wide / 2) * ZOOM);
    }
    const mesh = dust.current;
    if (!mesh) return;
    mesh.visible = isHit && (gap > 0 || isHoled);
    if (!mesh.visible) return;
    const open = Math.min(1, Math.max(0.06, (speed - 2500) / 4000));
    grains.forEach(({ aside, fast, size }, i) => {
      const passes = isHoled && i % 3 === 0;
      const along = gap && !passes ? Math.min(gone * fast, gap - 0.002) : gone * fast;
      const x = START + along * ZOOM;
      const y = aside * along * open * ZOOM;
      const isSeen = Math.abs(x) < WIDTH / 2 - 0.03 && Math.abs(y) < HEIGHT / 2 - 0.02;
      const shown = isSeen ? size * (0.5 + wide * 150) : 0;
      matrix.makeScale(shown, shown, 1);
      matrix.setPosition(x, y, 0.009);
      mesh.setMatrixAt(i, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group position={[X, Y, CELLAR.z[0] + 0.062]}>
      <mesh>
        <planeGeometry args={[WIDTH, HEIGHT]} />
        <meshBasicMaterial color="#0d1a20" />
      </mesh>
      {['#b9c6cc', '#b9c6cc', '#8fa0a8', '#8fa0a8'].map((color, i) => (
        <mesh
          key={i}
          ref={(one) => {
            halves.current[i] = one;
          }}
        >
          <planeGeometry />
          <meshBasicMaterial color={color} />
        </mesh>
      ))}
      <mesh ref={crater} position={[START, 0, 0.008]}>
        <circleGeometry args={[1, 28, -Math.PI / 2, Math.PI]} />
        <meshBasicMaterial color="#0d1a20" />
      </mesh>
      <mesh ref={ball} position={[0, 0, 0.01]}>
        <circleGeometry args={[1, 24]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <instancedMesh ref={dust} args={[undefined, undefined, DUST]} frustumCulled={false}>
        <circleGeometry args={[1, 8]} />
        <meshBasicMaterial color="#ffb46a" />
      </instancedMesh>
    </group>
  );
}
