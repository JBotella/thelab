import { Environment, Lightformer } from '@react-three/drei';

export function Lighting() {
  return (
    <>
      <color attach="background" args={['#b9d8e8']} />
      <hemisphereLight args={['#dfeaf0', '#7d766c', 1.3]} />

      {/* Sol a través de los lucernarios; su sombra cubre toda la nave. */}
      <directionalLight
        position={[6, 16, 4]}
        color="#ffe2b8"
        intensity={5.5}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-15}
        shadow-camera-right={15}
        shadow-camera-top={17}
        shadow-camera-bottom={-15}
        shadow-camera-near={1}
        shadow-camera-far={34}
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
