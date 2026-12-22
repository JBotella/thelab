import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import {
  AdditiveBlending,
  Color,
  type Group,
  type MeshBasicMaterial,
  type PointLight,
} from 'three';
import { BURNER } from '@/game/level/benches';
import { useSessionStore } from '@/state/sessionStore';
import { elementOf, FLAME_COLORS } from '@/systems/chemistry/elements';

/** Segundos que dura teñida la llama. */
const TEST_SECONDS = 8;
const BLUE = new Color('#4d7dff');

/** Llama del mechero de la mesa de química: azul, o del color del elemento que se prueba. */
export function FlameView() {
  const outer = useRef<Group>(null);
  const paint = useRef<MeshBasicMaterial>(null);
  const light = useRef<PointLight>(null);
  const flame = useSessionStore((state) => state.flame);

  useEffect(() => {
    const element = flame && elementOf(flame.element);
    const test = element && FLAME_COLORS[element.symbol];
    if (!element || !test) return;
    useSessionStore.setState({
      notice: `${element.name}: la llama del mechero se tiñe de ${test.name}.`,
    });
  }, [flame]);

  useFrame(({ clock }) => {
    const [mesh, material, lamp] = [outer.current, paint.current, light.current];
    if (!mesh || !material || !lamp) return;
    const { flame: current } = useSessionStore.getState();
    const age = current ? (performance.now() - current.since) / 1000 : Infinity;
    const element = current && age < TEST_SECONDS ? elementOf(current.element) : undefined;
    const tint = element && FLAME_COLORS[element.symbol];
    // Se aviva al echar la sal y se apaga poco a poco.
    const strength = tint ? Math.min(1, age * 4) * Math.min(1, (TEST_SECONDS - age) / 2) : 0;
    const color = BLUE.clone().lerp(new Color(tint?.color ?? '#4d7dff'), strength);
    const flicker =
      1 + Math.sin(clock.elapsedTime * 23) * 0.06 + Math.sin(clock.elapsedTime * 37) * 0.04;
    mesh.scale.set(1 + strength * 0.4, flicker * (1 + strength * 1.2), 1 + strength * 0.4);
    material.color.copy(color);
    lamp.color.copy(color);
    lamp.intensity = 0.3 + strength * 2.5;
  });

  const [x, y, z] = BURNER;
  return (
    <group position={[x, y, z]}>
      {/* El cono interior, más claro, y la llama, que crece hacia arriba desde la boca. */}
      <mesh position={[0, 0.02, 0]}>
        <coneGeometry args={[0.008, 0.04, 12]} />
        <meshBasicMaterial
          color="#9fd0ff"
          transparent
          opacity={0.8}
          blending={AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      <group ref={outer}>
        <mesh position={[0, 0.045, 0]}>
          <coneGeometry args={[0.016, 0.09, 14]} />
          <meshBasicMaterial ref={paint} transparent opacity={0.9} depthWrite={false} />
        </mesh>
      </group>
      <pointLight ref={light} position={[0, 0.08, 0]} distance={1.5} decay={2} />
    </group>
  );
}
