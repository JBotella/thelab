import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Mesh } from 'three';
import { usePlanetarium } from '@/state/planetariumStore';
import { useSessionStore } from '@/state/sessionStore';
import type { SkyBody } from '@/state/skySearch';
import { horizonAt, toRoom } from '@/systems/astronomy/ephemeris';

/** rad de la marca: una constelación ocupa mucho más que un astro. */
const reachOf = ({ kind, bright }: SkyBody) =>
  kind === 'Constelación' ? 0.2 : bright ? 0.075 : 0.035;

/** Aro alrededor de lo que se ha buscado, que lo sigue por el cielo. `far`: m al centro. */
export function TargetMark({ body, far }: { body: SkyBody; far: number }) {
  const ring = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    const { current } = ring;
    if (!current) return;
    const { days, place, from } = usePlanetarium.getState();
    const horizon = horizonAt(days, place.latitude, place.longitude);
    const [x, y, z] = toRoom(body.way(days, place), horizon);
    current.visible = !from && y > 0;
    current.position.set(x * far, y * far, z * far);
    // De cara al centro de la cúpula, y latiendo un poco para que se encuentre.
    current.lookAt(current.parent!.localToWorld(current.position.clone().set(0, 0, 0)));
    current.scale.setScalar(1 + 0.06 * Math.sin(clock.elapsedTime * 3));
  });
  // El trazo se ve igual de fino con cualquier aumento.
  const zoom = useSessionStore((state) => Math.round(state.zoom * 2) / 2);
  const reach = reachOf(body) * far;
  return (
    <mesh ref={ring} renderOrder={6}>
      <ringGeometry args={[reach, reach + 0.02 / zoom, 64]} />
      <meshBasicMaterial color="#ff8a2a" side={2} transparent opacity={0.9} depthWrite={false} />
    </mesh>
  );
}
