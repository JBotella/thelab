import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { DOME_SCREEN } from '@/game/level/dome';
import { screenLines, usePlanetarium } from '@/state/planetariumStore';
import { useWorldStore } from '@/state/worldStore';

const FONT = 'Bahnschrift, "DIN Alternate", "Arial Narrow", sans-serif';
const PIXELS_PER_METER = 500;
/** s entre una lectura y otra: con el cielo acelerado, los minutos vuelan. */
const INTERVAL = 0.1;

function draw(canvas: HTMLCanvasElement, { title, lines }: ReturnType<typeof screenLines>) {
  const { width: w, height: h } = canvas;
  const context = canvas.getContext('2d')!;
  // El fondo es la pantalla de los botones, que está detrás.
  context.clearRect(0, 0, w, h);
  context.fillStyle = '#06231b';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const rows = [
    ...(title ? [{ text: title, size: 0.32 }] : []),
    ...lines.map((text) => ({ text, size: title ? 0.21 : 0.27 })),
  ];
  // El mismo hueco encima, debajo y entre renglones.
  const gap = (1 - rows.reduce((sum, { size }) => sum + size, 0)) / (rows.length + 1);
  let top = gap;
  for (const { text, size } of rows) {
    context.font = `600 ${size * h}px ${FONT}`;
    context.fillText(text, w / 2, (top + size * 0.54) * h, w * 0.94);
    top += size + gap;
  }
}

/** Pantalla de la mesa de mandos de la cúpula: desde dónde se mira el cielo, y cuándo. */
export function DomeScreen() {
  const { position, width, height } = DOME_SCREEN;
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * PIXELS_PER_METER);
    canvas.height = Math.round(height * PIXELS_PER_METER);
    const made = new CanvasTexture(canvas);
    made.colorSpace = SRGBColorSpace;
    made.anisotropy = 8;
    return made;
  }, [width, height]);
  const wait = useRef(INTERVAL);
  const shown = useRef('');
  const map = useRef(texture);
  useEffect(() => {
    map.current = texture;
    shown.current = '';
    return () => texture.dispose();
  }, [texture]);
  useFrame((_, delta) => {
    wait.current += delta;
    if (wait.current < INTERVAL) return;
    wait.current = 0;
    const { days, place, from } = usePlanetarium.getState();
    const host = from ? useWorldStore.getState().world.entities[from]?.name : undefined;
    const next = screenLines(days, place, host);
    const key = JSON.stringify(next);
    if (key === shown.current) return;
    shown.current = key;
    draw(map.current.image as HTMLCanvasElement, next);
    map.current.needsUpdate = true;
  });
  return (
    <mesh position={position} rotation={[0, Math.PI / 2, 0]}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  );
}
