import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import {
  DoubleSide,
  Matrix4,
  Quaternion,
  Vector3,
  type Group,
  type InstancedMesh,
  type Mesh,
} from 'three';
import { CATAPULT, CATAPULT_FRAME, watchesCatapult } from '@/game/level/catapult';
import { CANOPY } from '@/game/runtime/CatapultRider';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import {
  cargoNow,
  fireCatapult,
  keepShot,
  readyCatapult,
  tellFailure,
  useCatapult,
} from '@/state/catapult';
import { Canopy } from './Canopy';
import { besideBeam, Trebuchet, type TrebuchetPose } from '@/systems/mechanics/trebuchet';

const { x: X, z: Z } = CATAPULT;
const { long: LONG, short: SHORT } = CATAPULT_FRAME;
/** kg/m³ de un cajón con piedras. */
const PACKED = 1700;
/** m entre los dos cabos de la honda. */
const APART = 0.42;
/** Trozos de cada cabo, para que haga comba. */
const LINKS = 10;
/** s que se ve la carga en la honda antes de salir. */
const SHOWS = 1.2;
/** s para agarrarse, si el que sale es quien juega. */
const BRACES = 3;

/** Cómo está antes de armarla la primera vez. */
const idle = new Trebuchet({
  ...CATAPULT_FRAME,
  ...{ weight: 4000, sling: 5, release: 45, load: 80, gravity: 9.81 },
}).pose;

const UP = new Vector3(0, 1, 0);
const [from, to, way, turn] = [new Vector3(), new Vector3(), new Vector3(), new Quaternion()];
/** De la catapulta, vista de lado, al mundo. */
const put = (out: Vector3, [ahead, up]: readonly [number, number], aside = 0) =>
  out.set(X + aside, up, Z + ahead);

/** Estira un cilindro de 1 m de un punto a otro. */
function stretch(mesh: Mesh | null, a: Vector3, b: Vector3): void {
  if (!mesh) return;
  way.subVectors(b, a);
  const far = way.length();
  mesh.position.copy(a).addScaledVector(way, 0.5);
  mesh.quaternion.copy(turn.setFromUnitVectors(UP, way.divideScalar(Math.max(far, 1e-6))));
  mesh.scale.set(1, far, 1);
}

const [a, b, spot] = [new Vector3(), new Vector3(), new Vector3()];
const link = new Matrix4();
const size3 = new Vector3();
/** m del centro del brazo a los que se apoya una cuerda en él. */
const RESTS = 0.17;
/** Con la honda vacía, la cuerda se apoya en el brazo por el lado de la bolsa: no lo cruza. */
function leanOn({ tip, butt, load }: TrebuchetPose, out: Vector3): void {
  const { along, aside } = besideBeam(tip, butt, [out.z - Z, out.y]);
  const bag = besideBeam(tip, butt, load);
  if (along <= 0 || bag.along <= 0) return;
  const side = Math.sign(bag.aside);
  const push = Math.min(RESTS, along) - aside * side;
  if (push <= 0) return;
  const long = Math.hypot(butt[0] - tip[0], butt[1] - tip[1]);
  out.z -= ((butt[1] - tip[1]) / long) * push * side;
  out.y += ((butt[0] - tip[0]) / long) * push * side;
}

/** Un cabo de una punta a otra. `sag`: m que hace de comba; no pasa del suelo. */
function hang(
  mesh: InstancedMesh,
  first: number,
  [start, end]: readonly [Vector3, Vector3],
  sag: number,
  pose: TrebuchetPose,
) {
  const at = (out: Vector3, share: number) => {
    out.lerpVectors(start, end, share);
    out.y = Math.max(0.03, out.y - sag * 4 * share * (1 - share));
    if (pose.isReleased && share > 0) leanOn(pose, out);
    return out;
  };
  for (let i = 0; i < LINKS; i++) {
    way.subVectors(at(b, (i + 1) / LINKS), at(a, i / LINKS));
    const far = way.length();
    spot.copy(a).addScaledVector(way, 0.5);
    turn.setFromUnitVectors(UP, way.divideScalar(Math.max(far, 1e-6)));
    mesh.setMatrixAt(first + i, link.compose(spot, turn, size3.set(1, far * 1.06, 1)));
  }
}

/** La catapulta: su brazo, el contrapeso, la honda y una bandera donde cae cada tiro. */
export function CatapultView({ runtime }: { runtime: GameRuntime }) {
  const beam = useRef<Group>(null);
  const crate = useRef<Group>(null);
  const bars = useRef<(Mesh | null)[]>([]);
  const ropes = useRef<InstancedMesh>(null);
  const pouch = useRef<Mesh>(null);
  const due = useRef(0);
  const flags = useRef<(Group | null)[]>([]);

  const failed = useRef(false);

  useFrame((_, delta) => {
    const state = useCatapult.getState();
    const { isNear, isDue, isRider, weight, sling, last, previous } = state;
    const near = watchesCatapult(runtime.eye);
    if (near !== isNear) useCatapult.setState({ isNear: near });
    if (near && !isNear) readyCatapult(runtime);
    due.current = isDue ? due.current + delta : 0;
    if (due.current > (isRider ? BRACES : SHOWS)) fireCatapult(runtime);
    const { shot, hasFailed } = runtime.catapult;
    if (shot) keepShot(shot);
    if (hasFailed && !failed.current) tellFailure();
    failed.current = hasFailed;
    const pose = runtime.catapultPose ?? idle;
    if (!beam.current || !crate.current || !ropes.current || !pouch.current) return;
    const { rest } = cargoNow(state);
    beam.current.position.set(X, CATAPULT_FRAME.axle, Z);
    const [tx, ty] = pose.tip;
    // El brazo largo es su −Z.
    beam.current.rotation.x = Math.atan2(ty - CATAPULT_FRAME.axle, -tx);
    put(from, pose.butt);
    put(to, pose.weight);
    const size = Math.cbrt(weight / PACKED);
    crate.current.position.copy(to);
    crate.current.scale.set(Math.min(1.45, size * 1.15), size, size);
    way.subVectors(from, to).normalize();
    crate.current.quaternion.setFromUnitVectors(UP, way);
    for (const [i, side] of [-0.28, 0.28].entries())
      stretch(bars.current[i] ?? null, put(from, pose.butt, side), put(to, pose.weight, side));
    // Vacía, la bolsa va chafada: su centro es el de la cuenta.
    const lift = pose.isReleased ? 0.05 : rest;
    const slack = sling - Math.hypot(pose.tip[0] - pose.load[0], pose.tip[1] - pose.load[1]);
    const sag = Math.sqrt(Math.max(0, slack - 0.02) * sling * 0.375);
    for (const [i, side] of [-APART / 2, APART / 2].entries()) {
      put(from, pose.tip, side * 0.3);
      put(to, pose.load, side).y += lift;
      hang(ropes.current, i * LINKS, [from, to], sag, pose);
    }
    ropes.current.instanceMatrix.needsUpdate = true;
    // La bolsa, por fuera de la carga: la honda tira de ella hacia la punta del brazo.
    put(to, pose.load).y += lift;
    pouch.current.position.copy(to);
    way.subVectors(put(from, pose.tip), to).normalize();
    if (!pose.isReleased && pose.load[1] < 0.01) way.set(0, 1, 0);
    pouch.current.quaternion.setFromUnitVectors(UP, way);
    pouch.current.scale
      .set(1, pose.isReleased ? 0.55 : 1, 1)
      .multiplyScalar(Math.min(pose.isReleased ? 0.24 : 1, rest + 0.05));
    for (const [i, note] of [last, previous].entries()) {
      const flag = flags.current[i];
      if (!flag) continue;
      flag.visible = note !== null;
      if (note) flag.position.set(...note.at);
    }
  });

  return (
    <>
      <Canopy
        radius={CANOPY}
        read={() => {
          const { rider } = runtime.catapult;
          if (!rider) return null;
          const [x, y, z] = rider.feetAt(runtime.blend);
          return { ...rider.canopy, position: [x, y + 1.4, z] };
        }}
      />
      <group ref={beam}>
        {/* Más grueso por el eje que por la punta. */}
        <mesh position={[0, 0, -LONG / 4]} castShadow>
          <boxGeometry args={[0.24, 0.3, LONG / 2]} />
          <meshStandardMaterial color="#8a5f36" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0, (-LONG * 3) / 4]} castShadow>
          <boxGeometry args={[0.16, 0.2, LONG / 2 + 0.04]} />
          <meshStandardMaterial color="#9c6d40" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0, SHORT / 2 + 0.06]} castShadow>
          <boxGeometry args={[0.3, 0.38, SHORT + 0.24]} />
          <meshStandardMaterial color="#7a522d" roughness={0.85} />
        </mesh>
        {[-0.4, -2.2, -4].map((z) => (
          <mesh key={z} position={[0, 0, z]}>
            <boxGeometry args={[0.26, 0.32, 0.07]} />
            <meshStandardMaterial color="#3a4046" roughness={0.5} metalness={0.7} />
          </mesh>
        ))}
      </group>
      <group ref={crate}>
        <mesh castShadow>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color="#6e4a2a" roughness={0.9} />
        </mesh>
        {[-0.32, 0.32].map((y) => (
          <mesh key={y} position={[0, y, 0]}>
            <boxGeometry args={[1.03, 0.09, 1.03]} />
            <meshStandardMaterial color="#3a4046" roughness={0.5} metalness={0.7} />
          </mesh>
        ))}
      </group>
      {[0, 1].map((i) => (
        <mesh key={i} ref={(mesh) => void (bars.current[i] = mesh)} castShadow>
          <cylinderGeometry args={[0.03, 0.03, 1, 8]} />
          <meshStandardMaterial color="#4a5157" roughness={0.45} metalness={0.7} />
        </mesh>
      ))}
      <instancedMesh
        ref={ropes}
        args={[undefined, undefined, LINKS * 2]}
        frustumCulled={false}
        castShadow
      >
        <cylinderGeometry args={[0.026, 0.026, 1, 8]} />
        <meshStandardMaterial color="#d9c08c" roughness={1} />
      </instancedMesh>
      {/* Media esfera de cuero, abierta hacia la punta del brazo. */}
      <mesh ref={pouch} castShadow>
        <sphereGeometry args={[1, 24, 10, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38]} />
        <meshStandardMaterial color="#5b3a22" roughness={0.9} side={DoubleSide} />
      </mesh>
      {['#e76624', '#8f999d'].map((color, i) => (
        <group key={color} ref={(group) => void (flags.current[i] = group)} visible={false}>
          <mesh position={[0, 1.1, 0]}>
            <cylinderGeometry args={[0.03, 0.03, 2.2, 8]} />
            <meshStandardMaterial color="#e8ecee" />
          </mesh>
          <mesh position={[0.42, 1.92, 0]}>
            <boxGeometry args={[0.8, 0.5, 0.02]} />
            <meshStandardMaterial color={color} />
          </mesh>
        </group>
      ))}
    </>
  );
}
