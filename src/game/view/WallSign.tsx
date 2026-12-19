import { useEffect, useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { SIGN } from '@/game/level/workshop';

const WIDTH = 2048;
const HEIGHT = 512;
const FONT = 'Bahnschrift, "DIN Alternate", "Arial Narrow", sans-serif';

function drawSign(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#ff7a1a';
  context.fillRect(90, 78, 44, 250);
  context.fillStyle = '#eef1ef';
  context.font = `700 345px ${FONT}`;
  context.fillText('THE LAB', 190, 328, WIDTH - 260);
  context.font = `600 84px ${FONT}`;
  context.fillText('Build. Experiment. Discover.', 92, 450, WIDTH - 180);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Rótulo pintado sobre el cartel de la pared norte. */
export function WallSign() {
  const texture = useMemo(() => drawSign(), []);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh position={SIGN.position} receiveShadow>
      <planeGeometry args={[SIGN.width, SIGN.height]} />
      <meshStandardMaterial map={texture} transparent roughness={0.7} />
    </mesh>
  );
}
