import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  CanvasTexture,
  LinearFilter,
  SRGBColorSpace,
  type BufferGeometry,
  type Mesh,
  type MeshBasicMaterial,
} from 'three';
import {
  canvasSize,
  FIRST_STEP,
  pixelsSeen,
  stepFor,
  UNREADABLE,
} from '@/engine/rendering/screenSize';
import { HALO } from './ScreenExtras';

/** Píxeles de alto desde los que se nota el resplandor. */
const GLOWS = 10;

interface ScreenOptions {
  /** m */
  readonly width: number;
  readonly height: number;
  /** s entre un dibujo y otro. */
  readonly interval: number;
}

/**
 * La imagen de una pantalla, con los píxeles que hacen falta según de cerca que se vea. `paint` la
 * dibuja y dice cómo queda, o que sigue igual; con `all`, hay que dibujarla aunque diga lo mismo.
 */
export function useScreen(
  { width, height, interval }: ScreenOptions,
  paint: (canvas: HTMLCanvasElement, all: boolean) => 'same' | 'lit' | 'dark',
) {
  const ratio = width / height;
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = canvasSize(FIRST_STEP, ratio);
    const created = new CanvasTexture(canvas);
    created.colorSpace = SRGBColorSpace;
    // Tiene siempre casi los píxeles que se ven: reducirla antes solo la emborronaría.
    created.generateMipmaps = false;
    created.minFilter = LinearFilter;
    created.anisotropy = 8;
    return created;
  }, [ratio]);
  useEffect(() => () => texture.dispose(), [texture]);

  const ref = useRef<Mesh<BufferGeometry, MeshBasicMaterial>>(null);
  const wait = useRef(Infinity);
  const step = useRef(FIRST_STEP);
  const painted = useRef<unknown>(null);
  const isLit = useRef(false);
  useFrame(({ camera, gl }, delta) => {
    wait.current += delta;
    const mesh = ref.current;
    const image = mesh?.material.map;
    if (wait.current < interval || !mesh || !image) return;
    wait.current = 0;
    const { x, y, z } = camera.position;
    const [ox, oy, oz] = mesh.matrixWorld.elements.slice(12, 15) as [number, number, number];
    const seen = pixelsSeen(
      height,
      Math.hypot(x - ox, y - oy, z - oz),
      camera.projectionMatrix.elements[5]!,
      gl.domElement.height,
    );
    const isNew = painted.current !== image;
    const next = stepFor(seen, isNew ? FIRST_STEP : step.current);
    const isResized = next !== (isNew ? FIRST_STEP : step.current);
    if (seen < UNREADABLE && !isNew && !isResized) return;
    const canvas = image.image as HTMLCanvasElement;
    step.current = next;
    painted.current = image;
    if (isResized) {
      [canvas.width, canvas.height] = canvasSize(next, ratio);
      // En la gráfica, una imagen no cambia de tamaño: se vuelve a crear.
      image.dispose();
    }
    const result = paint(canvas, isNew || isResized);
    if (result !== 'same') {
      image.needsUpdate = true;
      isLit.current = result === 'lit';
    }
    mesh.traverse((part) => {
      if (part.name === HALO) part.visible = isLit.current && seen > GLOWS;
    });
  });
  return { ref, texture };
}
