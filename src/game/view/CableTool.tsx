import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Vector3, type Mesh } from 'three';
import { rotate } from '@/core/math';
import { isCableKind } from '@/editor/wiring';
import { createCable, shapeCable } from '@/engine/rendering/cableGeometry';
import { useEditorStore } from '@/state/editorStore';
import { useWorldStore } from '@/state/worldStore';
import { findTerminal, toWorld } from '@/systems/electricity/terminals';
import type { Aim } from './Aim';

const MARK = { depthTest: false, depthWrite: false, transparent: true, opacity: 0.85 } as const;
const PREVIEW_RADIUS = 0.35;

/** Herramienta Cable: resalta el borne que se va a elegir y enseña el cable a medio poner. */
export function CableTool({ aim }: { aim: Aim }) {
  const active = useEditorStore(({ tool, placing, linkKind }) =>
    Boolean(tool === 'link' && !placing && isCableKind(linkKind)),
  );
  const markRef = useRef<Mesh>(null);
  const cableRef = useRef<Mesh>(null);
  const geometry = useMemo(() => createCable(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => useEditorStore.setState({ pointedTerminal: null }), [active]);

  useFrame(() => {
    const [mark, cable] = [markRef.current, cableRef.current];
    if (!active || !mark || !cable) return;
    const target = aim.pickTerminal();
    const name = target && `${target.entity.name} (${target.terminal.name})`;
    const state = useEditorStore.getState();
    if (name !== state.pointedTerminal) useEditorStore.setState({ pointedTerminal: name });

    mark.visible = target !== null;
    const { entities } = useWorldStore.getState().world;
    const start = state.linkStart;
    const origin = start?.entity ? entities[start.entity] : undefined;
    const from = origin && start?.terminal ? findTerminal(origin, start.terminal) : undefined;
    const loose = aim.pickStill(aim.sight());
    const end = target
      ? toWorld(target.entity.transform, target.terminal.position)
      : (loose?.point ?? null);
    if (target && end) {
      mark.position.set(...end);
      mark.scale.setScalar(target.terminal.size * 1.9);
    }
    cable.visible = Boolean(from && origin && end);
    if (!from || !origin || !end) return;
    const up = (rotation: typeof origin.transform.rotation) =>
      new Vector3(...rotate(rotation, [0, 1, 0]));
    shapeCable(
      geometry,
      {
        point: new Vector3(...toWorld(origin.transform, from.position)),
        direction: up(origin.transform.rotation),
      },
      {
        point: new Vector3(...end),
        direction: target
          ? up(target.entity.transform.rotation)
          : new Vector3(...(loose?.normal ?? [0, 1, 0])),
      },
      from.size * PREVIEW_RADIUS,
    );
  });

  if (!active) return null;
  return (
    <>
      <mesh ref={markRef} visible={false} renderOrder={12}>
        <sphereGeometry args={[1, 20, 14]} />
        <meshBasicMaterial color="#43d3e6" {...MARK} opacity={0.6} />
      </mesh>
      <mesh ref={cableRef} geometry={geometry} visible={false} renderOrder={11}>
        <meshBasicMaterial color="#ffd23f" {...MARK} />
      </mesh>
    </>
  );
}
