import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Color, Vector3, type PointLight } from 'three';
import { effects } from '@/engine/rendering/effects';
import { BURNER } from '@/game/level/benches';
import { useSessionStore } from '@/state/sessionStore';
import { elementOf, FLAME_COLORS } from '@/systems/chemistry/elements';

/** Segundos que dura teñida la llama. */
const TEST_SECONDS = 8;
const [BLUE, INNER] = [new Color('#3a6bff'), new Color('#9fd0ff')];
const [mouth, reach] = [new Vector3(...BURNER), new Vector3()];
const [color, tinted] = [new Color(), new Color()];

/** Llama del mechero de la mesa de química: azul, o del color del elemento que se prueba. */
export function FlameView() {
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

  useFrame(() => {
    const lamp = light.current;
    if (!lamp) return;
    const { flame: current } = useSessionStore.getState();
    const age = current ? (performance.now() - current.since) / 1000 : Infinity;
    const element = current && age < TEST_SECONDS ? elementOf(current.element) : undefined;
    const tint = element && FLAME_COLORS[element.symbol];
    // Se aviva al echar la sal y se apaga poco a poco.
    const strength = tint ? Math.min(1, age * 4) * Math.min(1, (TEST_SECONDS - age) / 2) : 0;
    color.copy(BLUE);
    if (tint) color.lerp(tinted.set(tint.color), strength);
    reach.set(0, 0.11 * (1 + strength * 1.1), 0);
    effects.flame(mouth, reach, 0.02 * (1 + strength * 0.5), { color, opacity: 0.9, worn: 0.35 });
    // El cono interior, más claro.
    reach.set(0, 0.045, 0);
    effects.flame(mouth, reach, 0.011, { color: INNER, opacity: 0.9, worn: 0.05 });
    lamp.color.copy(color);
    lamp.intensity = 0.3 + strength * 2.5;
  });

  const [x, y, z] = BURNER;
  return <pointLight ref={light} position={[x, y + 0.08, z]} distance={1.5} decay={2} />;
}
