import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import {
  Color,
  Matrix4,
  Quaternion,
  Vector3,
  type InstancedMesh,
  type Mesh,
  type MeshStandardMaterial,
} from 'three';
import { sound } from '@/engine/audio/SoundEngine';
import { WRECKER, WRECKER_PANES } from '@/game/level/wrecker';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { heardAt } from '../heardAt';
import { Panes } from './Panes';

/** Los bloques del muro que más tiene. */
const MOST = 96;
const [matrix, place, turn, size] = [new Matrix4(), new Vector3(), new Quaternion(), new Vector3()];
const [UP, along, shade] = [new Vector3(0, 1, 0), new Vector3(), new Color()];
const PIVOT = new Vector3(...WRECKER.pivot);

/** La bola con su cable, y el muro bloque a bloque. */
export function WreckerView({ runtime }: { runtime: GameRuntime }) {
  const ball = useRef<Mesh>(null);
  const cable = useRef<Mesh>(null);
  const wall = useRef<InstancedMesh>(null);
  const paint = useRef<MeshStandardMaterial>(null);
  const seen = useRef({ built: 0, knocks: 0 });

  useFrame(({ camera, gl }) => {
    const rig = runtime.rigs.wrecker;
    const at = rig.ballAt(runtime.blend);
    if (ball.current) {
      ball.current.position.set(...at);
      ball.current.scale.setScalar(rig.radius);
      const { color, roughness, metalness } = rig.stuff.visual;
      const coat = ball.current.material as MeshStandardMaterial;
      coat.color.set(rig.stuff.id === 'steel' ? '#4a5257' : color);
      coat.roughness = Math.max(0.4, roughness);
      coat.metalness = Math.min(0.85, metalness);
    }
    if (cable.current) {
      along.set(...at).sub(PIVOT);
      const long = along.length();
      cable.current.position.copy(PIVOT).addScaledVector(along, 0.5);
      cable.current.scale.y = long;
      cable.current.quaternion.setFromUnitVectors(UP, along.normalize());
    }
    const was = seen.current;
    const mesh = wall.current;
    if (mesh && (was.built !== rig.built || rig.fallen > 0)) {
      mesh.count = rig.blocks.length;
      rig.blocks.forEach((block, i) => {
        const { position, rotation } = rig.poseOf(block, runtime.blend);
        place.set(...position);
        turn.set(...rotation);
        size.set(...block.size).multiplyScalar(0.985);
        mesh.setMatrixAt(i, matrix.compose(place, turn, size));
        // Cada uno, de un tono algo distinto.
        const tone = 0.86 + (((block.row * 7 + block.column * 13) % 10) / 10) * 0.24;
        mesh.setColorAt(i, shade.setScalar(tone));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    if (was.built !== rig.built) {
      was.built = rig.built;
      paint.current?.color.set(rig.wall.color);
      gl.shadowMap.needsUpdate = true;
    }
    if (rig.knocks > was.knocks) {
      const heard = heardAt(at, camera.position.toArray());
      const level = Math.min(1, 0.12 + Math.sqrt(rig.knock / 40e3));
      sound.knock('thud', level, 26, heard);
      if (rig.wall.material === 'wood') sound.impact('wood', level / (1 + (heard.away / 8) ** 2));
      else sound.impact('hard', level / (1 + (heard.away / 8) ** 2));
    }
    was.knocks = rig.knocks;
  });

  return (
    <>
      <mesh ref={ball} castShadow>
        <sphereGeometry args={[1, 32, 20]} />
        <meshStandardMaterial color="#4a5257" roughness={0.45} metalness={0.85} />
      </mesh>
      <mesh ref={cable}>
        <cylinderGeometry args={[0.018, 0.018, 1, 8]} />
        <meshStandardMaterial color="#22282b" roughness={0.5} metalness={0.6} />
      </mesh>
      <instancedMesh
        ref={wall}
        args={[undefined, undefined, MOST]}
        frustumCulled={false}
        castShadow
        receiveShadow
      >
        <boxGeometry />
        <meshStandardMaterial ref={paint} roughness={0.9} />
      </instancedMesh>
      <Panes panes={WRECKER_PANES} />
    </>
  );
}
