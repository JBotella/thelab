import { AdditiveBlending, DataTexture, LinearFilter, SRGBColorSpace, type Texture } from 'three';

/** Lo que sobresale el resplandor por cada lado, en partes del alto de la pantalla. */
const SPILL = 0.4;
const SIDE = 32;
export const HALO = 'halo';

/** Un resplandor sin bordes: fuerte en el centro y nada en el borde. */
const glow = (() => {
  const data = new Uint8Array(SIDE * SIDE * 4);
  const fade = (i: number) => Math.sin((Math.PI * (i + 0.5)) / SIDE) ** 1.5;
  for (let y = 0; y < SIDE; y++)
    for (let x = 0; x < SIDE; x++) {
      const level = Math.round(255 * fade(x) * fade(y));
      data.set([level, level, level, 255], (y * SIDE + x) * 4);
    }
  const texture = new DataTexture(data, SIDE, SIDE);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
})();

/** La luz que se escapa alrededor de una pantalla encendida. */
function Halo({ width, height }: { width: number; height: number }) {
  return (
    <mesh name={HALO} visible={false}>
      <planeGeometry args={[width + height * SPILL * 2, height * (1 + SPILL * 2)]} />
      <meshBasicMaterial
        map={glow}
        color="#0b3f32"
        blending={AdditiveBlending}
        transparent
        depthWrite={false}
        toneMapped={false}
        polygonOffset
        polygonOffsetFactor={-1}
        polygonOffsetUnits={-1}
      />
    </mesh>
  );
}

/**
 * Lo que acompaña a una pantalla, dentro de su malla: el resplandor y, si se lee también por
 * detrás, la misma imagen a `back` metros.
 */
export function ScreenExtras({
  width,
  height,
  texture,
  back,
}: {
  width: number;
  height: number;
  texture: Texture;
  back?: number | undefined;
}) {
  return (
    <>
      <Halo width={width} height={height} />
      {back !== undefined && (
        <mesh position={[0, 0, -back]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[width, height]} />
          <meshBasicMaterial map={texture} toneMapped={false} />
          <Halo width={width} height={height} />
        </mesh>
      )}
    </>
  );
}
