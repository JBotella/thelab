import { Environment, Lightformer } from '@react-three/drei';
import { useState } from 'react';
import { Object3D } from 'three';
import { YARD } from '@/game/level/dimensions';

/** Centro de lo que cubre la sombra del sol: la nave y el patio. */
const SUN_TARGET_Z = 15;

export function Lighting() {
  const [sunTarget] = useState(() => {
    const target = new Object3D();
    target.position.set(0, 0, SUN_TARGET_Z);
    return target;
  });
  return (
    <>
      <hemisphereLight args={['#dfeaf0', '#7d766c', 1.3]} />

      {/* Entra por los lucernarios y por la persiana. */}
      <primitive object={sunTarget} />
      <directionalLight
        position={[15, 40, SUN_TARGET_Z + 10]}
        target={sunTarget}
        color="#ffe2b8"
        intensity={5.5}
        castShadow
        shadow-mapSize={[3072, 3072]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        // Alineada con los muros: así el mapa abarca lo justo.
        shadow-camera-up={[0, 0, -1]}
        shadow-camera-left={-YARD.halfWidth - 1.5}
        shadow-camera-right={YARD.halfWidth}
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
      <pointLight position={[-3, 2.5, -6.7]} intensity={7} distance={6} color="#ffd9a6" />
      <pointLight position={[8.5, 4, -2]} intensity={16} distance={10} color="#fff0dc" />
      <pointLight position={[-8, 4.3, 1]} intensity={16} distance={10} color="#fff0dc" />

      {/* Mesas de química y de electrónica. */}
      <pointLight position={[-10.6, 2.3, -4.6]} intensity={6} distance={5} color="#f2fbff" />
      <pointLight position={[-6, 2.5, 6.7]} intensity={7} distance={6} color="#f2fbff" />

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
