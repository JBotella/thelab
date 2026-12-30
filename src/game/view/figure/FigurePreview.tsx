import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type { Group } from 'three';
import { useFigure } from './useFigure';

/** rad/s a los que gira si no se le toca, y rad por píxel al arrastrarlo. */
const SPIN = 0.35;
const DRAG = 0.012;
/** Empieza casi de frente. */
const START = Math.PI - 0.4;

function Turntable() {
  const figure = useFigure();
  const canvas = useThree(({ gl }) => gl.domElement);
  const table = useRef<Group>(null);
  const isHeld = useRef(false);
  useEffect(() => {
    const hold = (event: PointerEvent) => {
      canvas.setPointerCapture(event.pointerId);
      isHeld.current = true;
    };
    const turn = (event: PointerEvent) => {
      if (isHeld.current && table.current) table.current.rotation.y += event.movementX * DRAG;
    };
    const drop = () => {
      isHeld.current = false;
    };
    canvas.addEventListener('pointerdown', hold);
    canvas.addEventListener('pointermove', turn);
    canvas.addEventListener('lostpointercapture', drop);
    return () => {
      canvas.removeEventListener('pointerdown', hold);
      canvas.removeEventListener('pointermove', turn);
      canvas.removeEventListener('lostpointercapture', drop);
    };
  }, [canvas]);
  useFrame((_, delta) => {
    if (table.current && !isHeld.current) table.current.rotation.y += SPIN * delta;
    figure?.pose(delta, 0, 0);
  });
  return (
    <group ref={table} rotation-y={START}>
      {figure && <primitive object={figure.object} />}
    </group>
  );
}

/** El personaje, dando vueltas despacio; arrastrando se le gira a mano. */
export default function FigurePreview() {
  return (
    <div className="look__preview">
      <Canvas
        camera={{ position: [0, 1.05, 5.2], fov: 22 }}
        dpr={[1, 1.5]}
        onCreated={({ camera }) => camera.lookAt(0, 0.93, 0)}
      >
        <hemisphereLight args={['#f4faff', '#8a8272', 1.9]} />
        <directionalLight position={[-3, 5, 5]} intensity={2.4} color="#fff4e2" />
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.55, 48]} />
          <meshStandardMaterial color="#4a555a" roughness={0.9} />
        </mesh>
        <Turntable />
      </Canvas>
    </div>
  );
}
