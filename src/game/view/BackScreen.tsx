import type { Texture } from 'three';
import type { Vec3 } from '@/core/math';

/** La pantalla de una pieza, repetida en su cara de atrás: la misma imagen, que se dibuja una vez. */
export function BackScreen({
  position: [x, y, z],
  width,
  height,
  texture,
}: {
  /** De la de delante. */
  position: Vec3;
  width: number;
  height: number;
  texture: Texture;
}) {
  return (
    <mesh position={[x, y, -z]} rotation={[0, Math.PI, 0]}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}
