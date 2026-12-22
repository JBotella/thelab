import { Environment, Lightformer } from '@react-three/drei';
import { useState } from 'react';
import { Object3D } from 'three';
import { add } from '@/core/math';
import { NORMAL_CONDITIONS, rulesOf } from '@/entities/simulation';
import {
  CHEMISTRY,
  ELECTRONICS,
  PHYSICS,
  roomCenter,
  STORAGE,
  YARD,
  YARD_CENTER_X,
} from '@/game/level/dimensions';
import { SUN_OFFSET, SUN_TARGET } from '@/game/level/sun';
import { useWorldStore } from '@/state/worldStore';

export function Lighting() {
  const { sun } = rulesOf(useWorldStore((state) => state.world.simulation));
  // El ojo se acostumbra: con la cuarta parte de luz se ve la mitad de claro.
  const daylight = Math.sqrt(sun / NORMAL_CONDITIONS.sun);
  const [sunTarget] = useState(() => {
    const target = new Object3D();
    target.position.set(...SUN_TARGET);
    return target;
  });
  return (
    <>
      <hemisphereLight args={['#dfeaf0', '#7d766c', 0.45 + 0.85 * Math.min(daylight, 1)]} />

      {/* Entra por los lucernarios y por la persiana. */}
      <primitive object={sunTarget} />
      <directionalLight
        position={add(SUN_TARGET, SUN_OFFSET)}
        target={sunTarget}
        color="#ffe2b8"
        intensity={5.5 * daylight}
        castShadow
        shadow-mapSize={[3456, 2880]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        // Alineada con los muros: así el mapa abarca lo justo.
        shadow-camera-up={[0, 0, -1]}
        shadow-camera-left={YARD.left - YARD_CENTER_X - 1.5}
        shadow-camera-right={YARD.right - YARD_CENTER_X + 1.5}
        shadow-camera-top={24.5}
        shadow-camera-bottom={-24.5}
        shadow-camera-near={1}
        shadow-camera-far={70}
      />

      {/* Luz de las luminarias sobre la zona de construcción: ancla los objetos al suelo. */}
      <spotLight
        position={[0.5, 5.1, 0.5]}
        angle={1.15}
        penumbra={0.9}
        intensity={75}
        decay={1.8}
        color="#fff0dc"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
      />
      <pointLight position={[10.7, 2.5, 4.4]} intensity={7} distance={6} color="#ffd9a6" />
      <pointLight position={[8.5, 4, -2]} intensity={16} distance={10} color="#fff0dc" />
      <pointLight position={[-8, 4.3, 1]} intensity={16} distance={10} color="#fff0dc" />

      {/* Las salas. La de física, con menos luz: así se ven los rayos. */}
      {[CHEMISTRY, ELECTRONICS, PHYSICS, STORAGE].map((room) => (
        <pointLight
          key={room.name}
          position={add(roomCenter(room), [0, 3.4, 0])}
          intensity={room === PHYSICS ? 12 : 24}
          distance={8.5}
          color="#f2fbff"
        />
      ))}

      {/* Reflejos para los metales: generados en local y renderizados una sola vez. */}
      <Environment resolution={128} frames={1} environmentIntensity={0.8}>
        <color attach="background" args={['#59666b']} />
        {[-5, 0, 5].map((z) => (
          <Lightformer key={z} position={[0, 5, z]} scale={[16, 0.8, 1]} intensity={5} />
        ))}
        <Lightformer position={[0, 1, 9]} scale={[8, 4, 1]} intensity={1.2} color="#cfe4ee" />
        <Lightformer position={[10, 1, 0]} scale={[6, 3, 1]} intensity={1.2} color="#ffc48a" />
      </Environment>
    </>
  );
}
