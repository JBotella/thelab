import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { CanvasTexture, SRGBColorSpace, type Sprite } from 'three';
import { boundsOf } from '@/core/geometry';
import { formatRpm } from '@/core/rpm';
import { getEntityShapes, isMotor } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';

const [WIDTH, HEIGHT] = [320, 80];
const INTERVAL = 0.15;
/** m desde los que se lee, y alto del rótulo por cada metro de distancia. */
const RANGE = 9;
const SIZE = 0.045;
/** rad/s por debajo de los que no hay nada que contar. */
const STILL = 0.02;

function createDial() {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  let shown = '';
  const write = (text: string) => {
    if (text === shown) return;
    shown = text;
    const context = canvas.getContext('2d')!;
    context.clearRect(0, 0, WIDTH, HEIGHT);
    context.fillStyle = 'rgba(18, 26, 29, 0.88)';
    context.beginPath();
    context.roundRect(2, 2, WIDTH - 4, HEIGHT - 4, 18);
    context.fill();
    context.fillStyle = '#ffd23f';
    context.font = '700 46px Bahnschrift, "DIN Alternate", "Arial Narrow", sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, WIDTH / 2, HEIGHT / 2 + 3, WIDTH - 28);
    texture.needsUpdate = true;
  };
  return { texture, write };
}

/** Lo que gira ahora mismo el eje de un motor, escrito sobre él. */
function Dial({ entity, runtime }: { entity: EntityRecord; runtime: GameRuntime }) {
  const ref = useRef<Sprite>(null);
  const wait = useRef(0);
  const dial = useMemo(() => createDial(), []);
  useEffect(() => () => dial.texture.dispose(), [dial]);
  const reach = useMemo(() => {
    const { min, max } = boundsOf(getEntityShapes(entity));
    return Math.max(...max.map((n, i) => n - min[i as 0])) / 2;
  }, [entity]);

  useFrame(({ camera }, delta) => {
    const sprite = ref.current;
    if (!sprite) return;
    const [x, y, z] = (runtime.poseOf(entity.id) ?? entity.transform).position;
    const away = Math.hypot(x - camera.position.x, y - camera.position.y, z - camera.position.z);
    wait.current += delta;
    if (wait.current >= INTERVAL) {
      wait.current = 0;
      const spin = runtime.isActive(entity.id) ? runtime.outputSpin(entity.id) : 0;
      // Conduciendo ya lo dice el cuadro.
      sprite.visible = away < RANGE && spin > STILL && runtime.driving !== entity.id;
      if (sprite.visible) dial.write(formatRpm(spin));
    }
    if (!sprite.visible) return;
    const height = SIZE * Math.max(away, 0.6);
    sprite.scale.set((height * WIDTH) / HEIGHT, height, 1);
    sprite.position.set(x, y + reach * 0.5, z);
  });

  return (
    <sprite ref={ref} visible={false} renderOrder={11}>
      <spriteMaterial map={dial.texture} transparent depthTest={false} depthWrite={false} />
    </sprite>
  );
}

export function RpmView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const motors = useMemo(() => Object.values(entities).filter(isMotor), [entities]);
  return motors.map((entity) => <Dial key={entity.id} entity={entity} runtime={runtime} />);
}
