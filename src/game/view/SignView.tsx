import { useEffect, useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import type { Sign } from '@/game/level/types';

const PIXELS_PER_METER = 300;
const MAX_WIDTH = 2048;
/** px de alto que hacen falta para que las letras no salgan mordidas. */
const MIN_HEIGHT = 128;
const FONT = 'Bahnschrift, "DIN Alternate", "Arial Narrow", sans-serif';

function drawSign({ text, subtitle, width, height }: Sign): CanvasTexture {
  const canvas = document.createElement('canvas');
  const scale = Math.min(Math.max(PIXELS_PER_METER, MIN_HEIGHT / height), MAX_WIDTH / width);
  const [w, h] = [Math.round(width * scale), Math.round(height * scale)];
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#eef1ef';
  if (subtitle) {
    context.font = `700 ${h * 0.67}px ${FONT}`;
    context.fillText(text, h * 0.37, h * 0.64, w - h * 0.5);
    context.font = `600 ${h * 0.165}px ${FONT}`;
    context.fillText(subtitle, h * 0.18, h * 0.88, w - h * 0.36);
    context.fillStyle = '#ff7a1a';
    context.fillRect(h * 0.175, h * 0.15, h * 0.086, h * 0.49);
  } else {
    context.font = `700 ${h * 0.74}px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, w / 2, h * 0.54, w * 0.9);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Rótulo pintado sobre una superficie del escenario. */
export function SignView({ sign }: { sign: Sign }) {
  const texture = useMemo(() => drawSign(sign), [sign]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh position={sign.position} rotation={sign.rotation} receiveShadow>
      <planeGeometry args={[sign.width, sign.height]} />
      <meshStandardMaterial map={texture} transparent depthWrite={false} roughness={0.7} />
    </mesh>
  );
}
