import { useEffect, useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { invert, rotate } from '@/core/math';
import { supplyOf } from '@/entities/registry';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { FollowPiece } from './FollowPiece';

function drawLabel(text: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [256, 48];
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#1d2326';
  context.font = '700 38px Bahnschrift, "DIN Alternate", "Arial Narrow", sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, 128, 26, 250);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Lo que da cada enchufe, impreso en su placa como en los de verdad. */
export function OutletLabels({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const outlets = Object.values(entities).filter(({ type }) => type === 'electric.outlet');
  const supply = outlets[0] && supplyOf(outlets[0]);
  const text = supply ? `${supply.voltage} V ~ ${supply.limit} A` : null;
  const texture = useMemo(() => (text ? drawLabel(text) : null), [text]);
  useEffect(() => () => texture?.dispose(), [texture]);
  if (!texture) return null;
  return outlets.map(({ id, params, transform }) => {
    const { width, height, depth } = params as { width: number; height: number; depth: number };
    // Que se lea derecha en cualquier pared: el borde de abajo es el que mira al suelo.
    const [x, , z] = rotate(invert(transform.rotation), [0, -1, 0]);
    const turn = Math.hypot(x, z) < 0.1 ? 0 : Math.round(Math.atan2(x, z) / (Math.PI / 2));
    return (
      <FollowPiece key={id} id={id} runtime={runtime}>
        {/* En el borde de abajo de la placa, por debajo del aro. */}
        <group rotation={[0, (turn * Math.PI) / 2, 0]}>
          <mesh
            position={[0, height * 0.2 + 0.0008, (turn % 2 ? width : depth) * 0.448]}
            rotation={[-Math.PI / 2, 0, 0]}
            receiveShadow
          >
            <planeGeometry args={[width * 0.5, width * 0.094]} />
            <meshStandardMaterial map={texture} transparent depthWrite={false} roughness={0.7} />
          </mesh>
        </group>
      </FollowPiece>
    );
  });
}
