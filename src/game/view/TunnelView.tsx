import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Points,
  ShaderMaterial,
  type Group,
  type Mesh,
} from 'three';
import { dampFactor } from '@/core/math';
import { TUNNEL, TUNNEL_SPOT, watchesTunnel } from '@/game/level/windTunnel';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { keepReading, tunnelPieces, useTunnel } from '@/state/tunnel';
import { AirSlice, INFLOW } from '@/systems/flight/slice';

const [COLUMNS, ROWS] = [224, 48];
const { x: X, from: FROM, to: TO, floor: FLOOR, top: TOP, fan: FAN } = TUNNEL;
const [LONG, TALL] = [(TO - FROM) / COLUMNS, (TOP - FLOOR) / ROWS];
/** Hilos de humo, y puntos de cada uno. */
const THREADS = 20;
const PUFFS = 315;
/** Pasos por imagen, y ms que se les dejan como mucho. */
const STEPS = 5;
const BUDGET = 4;
/** Casillas que avanza el humo por cada una que avanza el aire: si no, tardaría en cruzar. */
const HASTE = 2.2;
/** s entre dos lecturas. */
const READS = 0.25;
/** 1/s con los que el ventilador coge velocidad. */
const SPINS_UP = 1.2;

const SLOW = new Color('#338ced');
const EVEN = new Color('#f1f4f5');
const FAST = new Color('#e76624');
const tone = new Color();

/** Humo alrededor de lo que hay en el túnel: más despacio, azul; más deprisa, naranja. */
class Smoke {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly air = new AirSlice(COLUMNS, ROWS);
  private readonly at = new Float32Array(THREADS * PUFFS * 2);
  private readonly place: BufferAttribute;
  private readonly tint: BufferAttribute;
  private head = 0;
  private wait = 0;
  private readonly moves = { u: 0, v: 0 };
  /** x del corte. */
  private plane: number = X;

  constructor() {
    const geometry = new BufferGeometry();
    this.place = new BufferAttribute(new Float32Array(THREADS * PUFFS * 3), 3);
    this.tint = new BufferAttribute(new Float32Array(THREADS * PUFFS * 4), 4);
    geometry.setAttribute('position', this.place);
    geometry.setAttribute('tint', this.tint);
    this.points = new Points(
      geometry,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { height: { value: 800 } },
        vertexShader: /* glsl */ `
          attribute vec4 tint;
          uniform float height;
          varying vec4 shown;
          void main() {
            shown = tint;
            vec4 seen = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * seen;
            gl_PointSize = min(90.0, projectionMatrix[1][1] * height * 0.055 / -seen.z);
          }`,
        fragmentShader: /* glsl */ `
          varying vec4 shown;
          void main() {
            float far = length(gl_PointCoord - 0.5) * 2.0;
            float soft = smoothstep(1.0, 0.0, far) * shown.a;
            if (soft < 0.01) discard;
            gl_FragColor = vec4(shown.rgb, soft);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    this.clear();
  }

  show(isShown: boolean): void {
    this.points.visible = isShown;
  }

  clear(): void {
    this.at.fill(-1);
    this.air.restart();
  }

  /** Lo que hay en medio, en el corte por ese plano. */
  around(plane: number, solid: Uint8Array): void {
    this.plane = plane;
    this.air.fill(solid);
  }

  /** `share`: lo denso que es, de 0 a 1; `height`: px de alto de la imagen. */
  update(share: number, height: number): void {
    this.points.material.uniforms.height!.value = height;
    const { air, at, moves } = this;
    const start = performance.now();
    let steps = 0;
    while (steps < STEPS && performance.now() - start < BUDGET) {
      air.step();
      steps++;
    }
    // Un punto nuevo en cada hilo cada vez que el anterior se ha apartado un poco.
    this.wait -= steps * INFLOW * HASTE;
    if (this.wait <= 0) {
      this.wait += 0.72;
      this.head = (this.head + 1) % PUFFS;
      for (let i = 0; i < THREADS; i++) {
        const k = (i * PUFFS + this.head) * 2;
        at[k] = 1.5;
        at[k + 1] = ((i + 0.6) / THREADS) * (ROWS - 4) + 1;
      }
    }
    const [place, tint] = [this.place.array, this.tint.array];
    for (let i = 0; i < THREADS * PUFFS; i++) {
      const k = i * 2;
      let [x, y] = [at[k]!, at[k + 1]!];
      if (x < 0 || x > COLUMNS - 2) {
        tint[i * 4 + 3] = 0;
        continue;
      }
      air.at(x, y, moves);
      x += moves.u * steps * HASTE;
      y += moves.v * steps * HASTE;
      at[k] = x;
      at[k + 1] = y;
      place[i * 3] = this.plane;
      place[i * 3 + 1] = FLOOR + (y + 0.5) * TALL;
      place[i * 3 + 2] = FROM + (x + 0.5) * LONG;
      const pace = Math.hypot(moves.u, moves.v) / INFLOW;
      if (pace < 1) tone.lerpColors(SLOW, EVEN, Math.max(0, pace * 1.25 - 0.25));
      else tone.lerpColors(EVEN, FAST, Math.min(1, (pace - 1) * 1.6));
      tone.toArray(tint, i * 4);
      // Aparece y se va poco a poco.
      const fades = Math.min(1, x / 6, (COLUMNS - 2 - x) / 14);
      tint[i * 4 + 3] = 0.55 * share * Math.max(0, fades);
    }
    this.place.needsUpdate = this.tint.needsUpdate = true;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}

/** El túnel de viento: su ventilador, el humo y lo que marca la balanza. */
export function TunnelView({ runtime }: { runtime: GameRuntime }) {
  const blades = useRef<Group>(null);
  const strut = useRef<Mesh>(null);
  const smoke = useMemo(() => new Smoke(), []);
  useEffect(() => () => smoke.dispose(), [smoke]);
  const state = useRef({ wait: 0, sign: '', name: '', wasOn: false });

  useEffect(
    () => () => {
      runtime.setAirflow(0);
    },
    [runtime],
  );

  useFrame(({ size, viewport }, delta) => {
    const { isOn, speed, hasSmoke, isNear } = useTunnel.getState();
    const near = watchesTunnel(runtime.eye);
    if (near !== isNear) useTunnel.setState({ isNear: near });
    const wanted = isOn ? speed / 3.6 : 0;
    const now = runtime.airflow + (wanted - runtime.airflow) * dampFactor(SPINS_UP, delta);
    runtime.setAirflow(!isOn && now < 0.3 ? 0 : now);
    if (blades.current)
      blades.current.rotation.z += Math.min(0.9, runtime.airflow * 0.35 * delta * 4);
    const { current } = state;
    const isShown = near && hasSmoke && runtime.airflow > 1;
    smoke.show(isShown);
    if (!near) return;
    current.wait -= delta;
    if (current.wait <= 0) {
      current.wait = READS;
      const pieces = tunnelPieces((id) => runtime.poseOf(id)).filter(
        ({ id }) => !runtime.isGone(id),
      );
      const sign = pieces
        .map(({ id }) => {
          const { position, rotation } = runtime.poseOf(id)!;
          return [id, ...position, ...rotation].map((n) =>
            typeof n === 'number' ? n.toFixed(3) : n,
          );
        })
        .join('/');
      if (sign !== current.sign) {
        // Lo que hay ha cambiado: hay que volver a mirarle la forma.
        current.sign = sign;
        const middle = pieces.map(({ id }) => runtime.poseOf(id)!.position[0]);
        const plane =
          pieces.length > 0 ? middle.reduce((sum, x) => sum + x, 0) / pieces.length + 0.013 : X;
        smoke.around(plane, runtime.lookInTunnel(pieces, plane, COLUMNS, ROWS));
        const first = pieces[0];
        const spot = first && runtime.poseOf(first.id)!.position;
        if (strut.current) {
          // Lo que no llega a la balanza va sujeto a ella con un poste.
          const isHeld = first?.anchored === true && first.type.startsWith('primitive.');
          strut.current.visible = isHeld;
          if (isHeld && spot) {
            const long = Math.max(0.05, spot[1] - FLOOR);
            strut.current.position.set(spot[0], FLOOR + long / 2, spot[2]);
            strut.current.scale.set(1, long, 1);
          }
        }
        current.name =
          pieces.length === 0
            ? ''
            : pieces.length === 1
              ? first!.name
              : `${first!.name} y ${pieces.length - 1} más`;
      }
      const reading = runtime.tunnelReading(pieces);
      keepReading(
        reading && current.name
          ? { ...reading, name: current.name, speed: runtime.airflow * 3.6 }
          : null,
      );
    }
    if (isShown && !current.wasOn) smoke.clear();
    current.wasOn = isShown;
    // En una repetición parada, el humo también espera.
    if (isShown && delta > 0)
      smoke.update(Math.min(1, runtime.airflow / 6), size.height * viewport.dpr);
  });

  return (
    <>
      <group ref={blades} position={[X, FAN.y, FAN.z]}>
        {Array.from({ length: 7 }, (_, i) => (
          <group key={i} rotation={[0, 0, (i / 7) * Math.PI * 2]}>
            <mesh position={[0, FAN.radius * 0.56, 0]} rotation={[0, 0.6, 0]}>
              <boxGeometry args={[0.34, FAN.radius * 0.88, 0.02]} />
              <meshStandardMaterial color="#d8dde0" roughness={0.45} metalness={0.5} />
            </mesh>
          </group>
        ))}
      </group>
      <mesh ref={strut} visible={false} position={[X, 0.5, TUNNEL_SPOT.z]} castShadow>
        <cylinderGeometry args={[0.025, 0.035, 1, 14]} />
        <meshStandardMaterial color="#3a4046" roughness={0.5} metalness={0.6} />
      </mesh>
      <primitive object={smoke.points} />
    </>
  );
}
