import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { CanvasTexture, SRGBColorSpace, Vector3 } from 'three';
import { add, dot, quatFromEuler, rotate, scale, subtract, type Vec3 } from '@/core/math';
import type { Board } from '@/game/level/types';
import { useEditorStore } from '@/state/editorStore';
import { isExploring, readElement, useSessionStore } from '@/state/sessionStore';
import { isKey } from '@/state/keys';
import {
  CATEGORY_COLORS,
  CATEGORY_NAMES,
  ELEMENTS,
  elementOf,
  type ElementCategory,
} from '@/systems/chemistry/elements';
import { cellOf, elementAt, rectOf, SERIES } from '@/systems/chemistry/periodicLayout';

const PIXELS = 2800;
const FONT = 'Bahnschrift, "DIN Alternate", "Arial Narrow", sans-serif';
const INK = '#14181b';
/** Metros a los que se lee una casilla a pie. */
const REACH = 4;
const INTERVAL = 0.1;

/** Pinta la tabla entera: una casilla por elemento, con el color de su familia. */
function drawTable(aspect: number): CanvasTexture {
  const canvas = document.createElement('canvas');
  const [w, h] = [PIXELS, Math.round(PIXELS / aspect)];
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#1d2427';
  context.fillRect(0, 0, w, h);
  const box = (rect: ReturnType<typeof rectOf>) => ({
    x: rect.x * w,
    y: rect.y * h,
    cw: rect.w * w,
    ch: rect.h * h,
  });

  for (const element of ELEMENTS) {
    const { x, y, cw, ch } = box(rectOf(cellOf(element)));
    const pad = cw * 0.04;
    context.fillStyle = CATEGORY_COLORS[element.category];
    context.fillRect(x + pad, y + pad, cw - 2 * pad, ch - 2 * pad);
    context.fillStyle = INK;
    context.textBaseline = 'alphabetic';
    context.textAlign = 'left';
    context.font = `600 ${ch * 0.16}px ${FONT}`;
    context.fillText(String(element.number), x + cw * 0.1, y + ch * 0.22);
    context.textAlign = 'center';
    context.font = `700 ${ch * 0.38}px ${FONT}`;
    context.fillText(element.symbol, x + cw / 2, y + ch * 0.6);
    context.font = `500 ${ch * 0.12}px ${FONT}`;
    context.fillText(element.name, x + cw / 2, y + ch * 0.76, cw * 0.88);
    context.font = `400 ${ch * 0.11}px ${FONT}`;
    const mass = element.isotope ? `[${element.mass}]` : element.mass.toLocaleString('es');
    context.fillText(mass, x + cw / 2, y + ch * 0.9, cw * 0.88);
  }

  for (const { cell, label, row } of SERIES) {
    const { x, y, cw, ch } = box(rectOf(cell));
    const pad = cw * 0.04;
    context.fillStyle = CATEGORY_COLORS[row === 7 ? 'lanthanide' : 'actinide'];
    context.globalAlpha = 0.55;
    context.fillRect(x + pad, y + pad, cw - 2 * pad, ch - 2 * pad);
    context.globalAlpha = 1;
    context.fillStyle = INK;
    context.textAlign = 'center';
    context.font = `700 ${ch * 0.2}px ${FONT}`;
    context.fillText(label, x + cw / 2, y + ch * 0.58, cw * 0.9);
  }

  // Título y leyenda en el hueco de arriba, sobre los metales de transición.
  const title = box(rectOf({ column: 2, row: 0 }));
  const right = box(rectOf({ column: 11, row: 0 }));
  const span = right.x + right.cw - title.x;
  context.fillStyle = '#eef1ef';
  context.textAlign = 'left';
  context.font = `700 ${title.ch * 0.42}px ${FONT}`;
  context.fillText(
    'TABLA PERIÓDICA DE LOS ELEMENTOS',
    title.x + title.cw * 0.2,
    title.y + title.ch * 0.62,
    span,
  );
  context.fillStyle = '#ff7a1a';
  context.font = `600 ${title.ch * 0.2}px ${FONT}`;
  context.fillText(
    'Mira una casilla para leer su ficha',
    title.x + title.cw * 0.2,
    title.y + title.ch * 0.92,
    span,
  );
  const legend = Object.entries(CATEGORY_NAMES) as [ElementCategory, string][];
  const row1 = box(rectOf({ column: 2, row: 1 }));
  legend.forEach(([category, name], i) => {
    const column = Math.floor(i / 4);
    const line = i % 4;
    const x = row1.x + row1.cw * 0.2 + column * (span / 3);
    const y = row1.y + row1.ch * 0.2 + line * row1.ch * 0.42;
    const size = row1.ch * 0.3;
    context.fillStyle = CATEGORY_COLORS[category];
    context.fillRect(x, y, size, size);
    context.fillStyle = '#eef1ef';
    context.font = `500 ${row1.ch * 0.26}px ${FONT}`;
    context.textBaseline = 'middle';
    context.fillText(name, x + size * 1.4, y + size / 2, span / 3 - size * 1.6);
    context.textBaseline = 'alphabetic';
  });

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Ejes de la cara de la tabla en el mundo: hacia la derecha, hacia arriba y hacia fuera. */
function axesOf({ rotation }: Board): { right: Vec3; up: Vec3; out: Vec3 } {
  const turn = quatFromEuler(...rotation);
  return {
    right: rotate(turn, [1, 0, 0]),
    up: rotate(turn, [0, 1, 0]),
    out: rotate(turn, [0, 0, 1]),
  };
}

/** Punto de la tabla que corta un rayo, en fracciones desde arriba a la izquierda; null si no. */
function pointOn(
  board: Board,
  origin: Vec3,
  direction: Vec3,
  reach: number,
): [number, number] | null {
  const { right, up, out } = axesOf(board);
  const facing = dot(direction, out);
  if (facing >= -1e-6) return null;
  const distance = dot(subtract(board.position, origin), out) / facing;
  if (distance <= 0 || distance > reach) return null;
  const offset = subtract(add(origin, scale(direction, distance)), board.position);
  const x = dot(offset, right) / board.width + 0.5;
  const y = 0.5 - dot(offset, up) / board.height;
  return x >= 0 && x <= 1 && y >= 0 && y <= 1 ? [x, y] : null;
}

/** Marco sobre la casilla del elemento que se lee o se mira. */
function Highlight({ board }: { board: Board }) {
  const aimed = useSessionStore((state) => state.aimedElement);
  const reading = useSessionStore((state) => state.element);
  const element = elementOf(aimed ?? reading ?? 0);
  if (!element) return null;
  const { x, y, w, h } = rectOf(cellOf(element));
  const position: Vec3 = [(x + w / 2 - 0.5) * board.width, (0.5 - y - h / 2) * board.height, 0.004];
  return (
    <mesh position={position}>
      <planeGeometry args={[w * board.width * 1.08, h * board.height * 1.08]} />
      <meshBasicMaterial color="#ff7a1a" transparent opacity={0.45} depthWrite={false} />
    </mesh>
  );
}

/**
 * Tabla periódica de la pared. A pie, lo que se mira queda marcado y E abre su ficha, que sigue a
 * la mirada. Al construir, un clic en una casilla abre la ficha con la tabla entera.
 */
export function PeriodicTableView({ board }: { board: Board }) {
  const aspect = board.width / board.height;
  const texture = useMemo(() => drawTable(aspect), [aspect]);
  useEffect(() => () => texture.dispose(), [texture]);
  const get = useThree((state) => state.get);
  const wait = useRef(0);

  useFrame((_, delta) => {
    wait.current += delta;
    if (wait.current < INTERVAL) return;
    wait.current = 0;
    const session = useSessionStore.getState();
    let aimed: number | null = null;
    if (isExploring(session)) {
      const { camera } = get();
      const direction = camera.getWorldDirection(new Vector3()).toArray();
      const point = pointOn(board, camera.position.toArray(), direction, REACH);
      aimed = point && elementAt(...point);
    }
    if (aimed === session.aimedElement) return;
    // La ficha abierta sigue a la mirada.
    const element = session.element !== null && aimed !== null ? aimed : session.element;
    useSessionStore.setState({ aimedElement: aimed, element });
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const session = useSessionStore.getState();
      if (!isKey(event, 'use') || event.repeat || !isExploring(session) || session.drone) return;
      if (session.aimed || session.held || session.jar !== null) return;
      if (session.element !== null) readElement(null);
      else if (session.aimedElement !== null) readElement(session.aimedElement);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const onClick = (event: ThreeEvent<MouseEvent>) => {
    const { mode } = useSessionStore.getState();
    if (mode !== 'build' || useEditorStore.getState().placing || !event.uv) return;
    const element = elementAt(event.uv.x, 1 - event.uv.y);
    if (element === null) return;
    event.stopPropagation();
    readElement(element);
  };

  return (
    <group position={board.position} rotation={board.rotation}>
      <mesh onClick={onClick} receiveShadow>
        <planeGeometry args={[board.width, board.height]} />
        <meshStandardMaterial map={texture} roughness={0.8} />
      </mesh>
      <Highlight board={board} />
    </group>
  );
}
