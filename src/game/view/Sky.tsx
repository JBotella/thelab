import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  BackSide,
  BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  type Group,
  MathUtils,
  type MeshBasicMaterial,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import { scale } from '@/core/math';
import { NORMAL_CONDITIONS, rulesOf } from '@/entities/simulation';
import { weatherOf, type Weather } from '@/entities/weather';
import { noise } from '@/engine/rendering/surfaceTextures';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { windOf } from '@/systems/mechanics/wind';
import { useWorldStore } from '@/state/worldStore';

/** De qué color deja la noche lo que de día es blanco. */
const NIGHT = new Color('#141c30');
/** Dentro del alcance de la cámara, que va siempre en su centro. */
const RADIUS = 170;
const CLOUD_HEIGHT = 60;
const CLOUD_SPAN = 340;
const CLOUD_PIXELS = 256;
const STARS = 500;

/** Colores del cielo, de lo alto al horizonte. */
function skyColors({ toSun, direct, diffuse, clouds }: Weather) {
  const daylight = Math.min(1, Math.sqrt((direct + diffuse) / NORMAL_CONDITIONS.sun));
  const shade = NIGHT.clone().lerp(new Color('#ffffff'), daylight);
  // Al salir y al ponerse el sol, el horizonte arde, salvo que lo tapen las nubes.
  const low = 1 - MathUtils.smoothstep(Math.abs(toSun[1]), 0.02, 0.35);
  const glow = (direct > 0 ? low : 0) * (1 - clouds);
  const mix = (clear: string, covered: string, burning: string, share: number) =>
    new Color(clear)
      .lerp(new Color(covered), clouds)
      .multiply(shade)
      .lerp(new Color(burning), glow * share);
  return {
    zenith: mix('#6fa9d2', '#8f999e', '#5d6fa0', 0.4),
    middle: mix('#b4d5e6', '#a9b2b6', '#e59a72', 0.6),
    horizon: mix('#dfe9ea', '#bcc4c6', '#ffb27a', 0.75),
    shade,
  };
}

function drawSky({ zenith, middle, horizon }: ReturnType<typeof skyColors>): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const context = canvas.getContext('2d')!;
  const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, zenith.getStyle());
  gradient.addColorStop(0.36, middle.getStyle());
  gradient.addColorStop(0.49, horizon.getStyle());
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Nubes blancas sobre transparente: más juntas cuanto más cubierto. Se repite sin costuras. */
function drawClouds(cover: number): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = CLOUD_PIXELS;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(CLOUD_PIXELS, CLOUD_PIXELS);
  for (let i = 0; i < CLOUD_PIXELS ** 2; i++) {
    const [u, v] = [(i % CLOUD_PIXELS) / CLOUD_PIXELS, Math.floor(i / CLOUD_PIXELS) / CLOUD_PIXELS];
    const puff =
      noise(u, v, 5, 5, 21) * 0.55 + noise(u, v, 12, 12, 22) * 0.3 + noise(u, v, 32, 32, 23) * 0.15;
    const density = MathUtils.smoothstep(puff, 0.78 - cover * 0.75, 0.98 - cover * 0.6);
    const tone = 255 - puff * density * (40 + cover * 90);
    image.data.set([tone, tone, tone, density * 235], i * 4);
  }
  context.putImageData(image, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(2, 2);
  return texture;
}

/** Las nubes se deshacen hacia los bordes: sin ella se vería dónde acaba la capa. */
function drawFade(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d')!;
  const gradient = context.createRadialGradient(64, 64, 20, 64, 64, 63);
  gradient.addColorStop(0, '#ffffff');
  gradient.addColorStop(1, '#000000');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  return new CanvasTexture(canvas);
}

function Clouds({ cover, runtime, shade }: { cover: number; runtime: GameRuntime; shade: Color }) {
  const texture = useMemo(() => drawClouds(cover), [cover]);
  useEffect(() => () => texture.dispose(), [texture]);
  const fade = useMemo(() => drawFade(), []);
  useEffect(() => () => fade.dispose(), [fade]);
  const ref = useRef<MeshBasicMaterial>(null);
  useFrame((_, delta) => {
    const map = ref.current?.map;
    // Van con el viento, y nunca están del todo quietas.
    if (!map) return;
    const { speed, turn } = runtime.breeze;
    const [vx, , vz] = windOf(0.4 + speed, turn);
    const span = CLOUD_SPAN / map.repeat.x;
    map.offset.x -= (vx * Math.min(delta, 0.1)) / span;
    map.offset.y -= (vz * Math.min(delta, 0.1)) / span;
  });
  return (
    <mesh position={[0, CLOUD_HEIGHT, 0]} rotation={[Math.PI / 2, 0, 0]} renderOrder={-1}>
      <planeGeometry args={[CLOUD_SPAN, CLOUD_SPAN]} />
      <meshBasicMaterial
        ref={ref}
        map={texture}
        alphaMap={fade}
        color={shade}
        fog={false}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}

function Stars() {
  const geometry = useMemo(() => {
    const points: number[] = [];
    for (let i = 0; i < STARS; i++) {
      // Espiral: reparte los puntos por igual en la media esfera.
      const y = 0.06 + 0.94 * ((i + 0.5) / STARS);
      const turn = i * 2.39996 + Math.sin(i * 7.1);
      const flat = Math.sqrt(1 - y * y);
      points.push(Math.cos(turn) * flat, y, Math.sin(turn) * flat);
    }
    const stars = new BufferGeometry();
    stars.setAttribute(
      'position',
      new Float32BufferAttribute(
        points.map((n) => n * RADIUS * 0.95),
        3,
      ),
    );
    return stars;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <points geometry={geometry} renderOrder={-2}>
      <pointsMaterial color="#e8eeff" size={1.6} sizeAttenuation={false} fog={false} />
    </points>
  );
}

export function Sky({ runtime }: { runtime: GameRuntime }) {
  const simulation = useWorldStore((state) => state.world.simulation);
  const rules = useMemo(() => rulesOf(simulation), [simulation]);
  const weather = useMemo(() => weatherOf(rules), [rules]);
  const colors = useMemo(() => skyColors(weather), [weather]);
  const texture = useMemo(() => drawSky(colors), [colors]);
  useEffect(() => () => texture.dispose(), [texture]);
  const { toSun, direct, dark, clouds, rain } = weather;
  // La niebla es del color del horizonte: el suelo lejano se funde con el cielo. Con lluvia, antes.
  const far = 210 - rain * 2.8;
  const dome = useRef<Group>(null);
  // El cielo no se acerca por mucho que se ande.
  useFrame(({ camera }) => dome.current?.position.set(camera.position.x, 0, camera.position.z));
  return (
    <>
      <fog attach="fog" args={[colors.horizon, far * 0.3, far]} />
      <group ref={dome}>
        <mesh renderOrder={-3}>
          <sphereGeometry args={[RADIUS, 24, 24]} />
          <meshBasicMaterial
            map={texture}
            side={BackSide}
            fog={false}
            toneMapped={false}
            depthWrite={false}
          />
        </mesh>
        {dark && clouds < 0.7 && <Stars />}
        {direct > 0 && toSun[1] > 0 && (
          <mesh position={scale(toSun, RADIUS * 0.93)} renderOrder={-2}>
            <sphereGeometry args={[4, 20, 16]} />
            <meshBasicMaterial color="#fff3d0" fog={false} toneMapped={false} />
          </mesh>
        )}
        {clouds > 0 && <Clouds cover={clouds} runtime={runtime} shade={colors.shade} />}
      </group>
    </>
  );
}
