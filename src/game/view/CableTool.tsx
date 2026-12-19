import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Vector3, type Mesh } from 'three';
import { rotate } from '@/core/math';
import { createCable, shapeCable } from '@/engine/rendering/cableGeometry';
import { isLineKind } from '@/entities/connections';
import type { EntityRecord, Terminal } from '@/entities/types';
import { useEditorStore } from '@/state/editorStore';
import { useWorldStore } from '@/state/worldStore';
import { toWorld } from '@/systems/electricity/terminals';
import { endsFor } from '@/systems/network/lines';
import type { Aim } from './Aim';

const MARK = { depthTest: false, depthWrite: false, transparent: true, opacity: 0.85 } as const;
const PREVIEW_RADIUS = 0.35;

/** Cables y tuberías: resalta el borne o la boca que se va a elegir y enseña lo que hay a medio poner. */
export function CableTool({ aim }: { aim: Aim }) {
  const active = useEditorStore(({ tool, placing, linkKind }) =>
    Boolean(tool === 'link' && !placing && isLineKind(linkKind)),
  );
  const markRef = useRef<Mesh>(null);
  const cableRef = useRef<Mesh>(null);
  const geometry = useMemo(() => createCable(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => useEditorStore.setState({ pointedTerminal: null }), [active]);

  useFrame(() => {
    const [mark, cable] = [markRef.current, cableRef.current];
    if (!active || !mark || !cable) return;
    const state = useEditorStore.getState();
    const { linkKind } = state;
    if (!isLineKind(linkKind)) return;
    const target = aim.pickTerminal(linkKind);
    const name = target && `${target.entity.name} (${target.terminal.name})`;
    if (name !== state.pointedTerminal) useEditorStore.setState({ pointedTerminal: name });

    mark.visible = target !== null;
    const { entities } = useWorldStore.getState().world;
    const start = state.linkStart;
    const origin = start?.entity ? entities[start.entity] : undefined;
    const from = origin && endsFor(linkKind, origin).find(({ id }) => id === start?.terminal);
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
    const out = (entity: EntityRecord, { direction = [0, 1, 0] }: Terminal) =>
      new Vector3(...rotate(entity.transform.rotation, direction));
    shapeCable(
      geometry,
      {
        point: new Vector3(...toWorld(origin.transform, from.position)),
        direction: out(origin, from),
      },
      {
        point: new Vector3(...end),
        direction: target
          ? out(target.entity, target.terminal)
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
