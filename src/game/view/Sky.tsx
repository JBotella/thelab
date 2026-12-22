import { useEffect, useMemo } from 'react';
import { BackSide, CanvasTexture, Color, SRGBColorSpace } from 'three';
import { NORMAL_CONDITIONS, rulesOf } from '@/entities/simulation';
import { useWorldStore } from '@/state/worldStore';

/** La niebla es del color del horizonte: el suelo lejano se funde con el cielo. */
const HORIZON = '#dfe9ea';
const ZENITH = '#6fa9d2';
/** De qué color deja la noche lo que de día es blanco. */
const NIGHT = '#141c30';
/** Dentro del alcance de la cámara desde cualquier punto del patio. */
const RADIUS = 170;

function drawSky(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const context = canvas.getContext('2d')!;
  const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, ZENITH);
  gradient.addColorStop(0.36, '#b4d5e6');
  gradient.addColorStop(0.49, HORIZON);
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function Sky() {
  const texture = useMemo(() => drawSky(), []);
  useEffect(() => () => texture.dispose(), [texture]);
  const { sun } = rulesOf(useWorldStore((state) => state.world.simulation));
  const shade = useMemo(() => {
    const daylight = Math.min(1, Math.sqrt(sun / NORMAL_CONDITIONS.sun));
    return new Color(NIGHT).lerp(new Color('#ffffff'), daylight);
  }, [sun]);
  const horizon = useMemo(() => new Color(HORIZON).multiply(shade), [shade]);
  return (
    <>
      <fog attach="fog" args={[horizon, 45, 125]} />
      <mesh>
        <sphereGeometry args={[RADIUS, 24, 24]} />
        <meshBasicMaterial
          map={texture}
          color={shade}
          side={BackSide}
          fog={false}
          toneMapped={false}
          depthWrite={false}
        />
      </mesh>
    </>
  );
}
