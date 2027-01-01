import type { PlacedShape } from '@/core/shapes';

/** Mamparas de cristal, muy claras: lo importante es lo que hay detrás. */
export function Panes({ panes }: { panes: readonly PlacedShape[] }) {
  return panes.map(({ shape, position, rotation }, i) => (
    <mesh key={i} position={position} quaternion={rotation} renderOrder={2}>
      <boxGeometry
        args={shape.kind === 'box' ? [shape.width, shape.height, shape.depth] : undefined}
      />
      <meshStandardMaterial
        color="#cfe9f2"
        transparent
        opacity={0.09}
        roughness={0.05}
        depthWrite={false}
      />
    </mesh>
  ));
}
