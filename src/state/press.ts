import { create } from 'zustand';
import { IDENTITY, type Vec3 } from '@/core/math';
import type { Shape } from '@/core/shapes';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import type { PressRecord } from '@/game/runtime/Press';
import { action, choice, range, unit, type RigSetting } from '@/game/runtime/rigs/Rig';
import { PRESS, PRESS_SIZES } from '@/game/level/press';
import { getMaterial } from '@/materials/catalog';
import { CRUSHABLES, type Crushable } from '@/systems/materials/crushing';
import { crushableOf, CRUSH_MATERIALS } from '@/systems/materials/crushLaws';
import { commitEntities } from './editorActions';
import { useEditorStore } from './editorStore';
import { useSessionStore } from './sessionStore';

interface PressState {
  readonly isNear: boolean;
  /** Hay algo del jugador en la bancada, sin prensar aún. */
  readonly isWaiting: boolean;
  /** No hay nada puesto, ni de muestra ni suyo. */
  readonly isEmpty: boolean;
  /** Lo que se lee en el panel. */
  readonly one: Crushable;
  readonly record: PressRecord | null;
  /** N ahora mismo. */
  readonly force: number;
  readonly hasMaxed: boolean;
  /** N a los que se para. */
  readonly limit: number;
}

export const usePress = create<PressState>()(() => ({
  isNear: false,
  isWaiting: false,
  isEmpty: false,
  one: CRUSHABLES[0]!,
  record: null,
  force: 0,
  hasMaxed: false,
  limit: PRESS.most,
}));

/** N de una tonelada. */
const TONNE = 9810;
const MADE = { name: 'A medida' } as const;
const NOTHING = { name: 'Nada: pondré la mía' } as const;

const say = (notice: string) => useSessionStore.setState({ notice });

/** Baja el plato. Si la pieza ya no da más de sí, pone otra igual. */
export function pressDown(runtime: GameRuntime): void {
  const { crusher: press } = runtime;
  if (press.phase === 'down') return say('Ya está bajando.');
  // Lo que se haya dejado encima de la bancada va primero.
  const left = runtime.onPress;
  const problem = left.length > 0 ? runtime.feedPress(left) : null;
  if (problem) return say(problem);
  if (press.isEmpty)
    return say('La prensa está vacía: deja algo tuyo en la bancada, o pulsa PIEZA.');
  if (press.hasMaxed) press.renew();
  press.press();
}

export function raisePress({ crusher: press }: GameRuntime): void {
  press.raise();
}

/**
 * Mete lo que se haya dejado encima o, si no hay nada, lo que esté elegido al construir. Si tampoco,
 * quita la pieza de muestra y deja sitio para la del jugador.
 */
export function pressMine(runtime: GameRuntime): void {
  const left = runtime.onPress;
  const chosen = left.length > 0 ? left : useEditorStore.getState().selection;
  if (chosen.length === 0) {
    if (runtime.crusher.isMine) return say('La tuya ya está puesta. Con QUITAR sale entera.');
    runtime.crusher.clear();
    return say('La prensa queda vacía: deja lo tuyo en la bancada y pulsa PRENSAR.');
  }
  const problem = runtime.feedPress(chosen);
  say(
    problem ??
      `En la prensa: ${runtime.crusher.specimen.name.toLowerCase()}. Con QUITAR vuelve a salir, entera.`,
  );
}

/** Saca la pieza del jugador, entera, y la deja al lado: en la bancada la volvería a coger. */
function takeOut(runtime: GameRuntime): boolean {
  if (!runtime.crusher.isMine) return false;
  const aside = runtime.takeFromPress();
  if (aside.length > 0) commitEntities(aside);
  say(
    aside.length > 0
      ? 'Tu pieza está entera otra vez, en el suelo, al lado de la prensa.'
      : 'Tu pieza está entera otra vez, en el sitio en el que la pusiste.',
  );
  return true;
}
export function takeMine(runtime: GameRuntime): void {
  if (!takeOut(runtime)) return say('No hay ninguna pieza tuya en la prensa.');
  // Vacía, para poner otra: la de muestra estorbaría.
  runtime.crusher.clear();
}

export function nextPiece(runtime: GameRuntime): void {
  const { crusher: press } = runtime;
  if (takeOut(runtime)) return;
  const kind = (press.kind + 1) % CRUSHABLES.length;
  press.load(kind);
  say(`En la prensa: ${CRUSHABLES[kind]!.name.toLowerCase()}.`);
}

// ---------- A medida ----------
const FORMS = [
  { name: 'Cilindro' },
  { name: 'Bloque' },
  { name: 'Esfera' },
  { name: 'Cono' },
] as const;
const STUFFS = CRUSH_MATERIALS.map((id) => ({ id, name: getMaterial(id).name })).sort((a, b) =>
  a.name.localeCompare(b.name, 'es'),
);
/** La última que se ha hecho a medida. */
let made = { form: 'Cilindro', stuff: 'Acero', wide: 0.2, height: 0.25 };

function shapeOf({ form, wide, height }: typeof made): Shape {
  if (form === 'Esfera') return { kind: 'sphere', radius: wide / 2 };
  if (form === 'Bloque') return { kind: 'box', width: wide, height, depth: wide };
  return { kind: form === 'Cono' ? 'cone' : 'cylinder', radius: wide / 2, height };
}

function make({ crusher: press }: GameRuntime, changes: Partial<typeof made>): void {
  made = { ...made, ...changes };
  const height = made.form === 'Esfera' ? made.wide : made.height;
  const shapes = [
    { shape: shapeOf(made), position: [0, height / 2, 0] as Vec3, rotation: IDENTITY },
  ];
  const materialId = STUFFS.find(({ name }) => name === made.stuff)!.id;
  const pieces = [{ materialId, shapes }];
  const half = made.wide / 2;
  const bounds = { min: [-half, 0, -half] as Vec3, max: [half, height, half] as Vec3 };
  const name = `${made.form} de ${made.stuff.toLowerCase()}`;
  press.loadOwn({ is: crushableOf(name, pieces, bounds), ids: [], pieces });
}

/** Lo que se ajusta en la prensa. Con una pieza del jugador puesta no se hace otra: antes se quita. */
export function pressSettings(runtime: GameRuntime): readonly RigSetting[] {
  const { crusher: press } = runtime;
  const isMade = press.own !== null && !press.isMine;
  const centimetres = unit('cm', 0, 100);
  return [
    action('Prensar', 'press'),
    action('Subir', 'raise'),
    ...(press.isMine ? [action('Quitar la tuya', 'out')] : []),
    range('Aprieta hasta', press.limit / TONNE, [1, 2000, 1], unit('t'), (tonnes) => {
      press.limit = tonnes * TONNE;
    }),
    range('Velocidad', press.pace, [0.1, 4, 0.1], unit('×', 1), (pace) => (press.pace = pace)),
    ...(press.isMine
      ? []
      : [
          choice(
            'Pieza',
            [...CRUSHABLES, MADE, NOTHING],
            press.isEmpty ? NOTHING.name : isMade ? MADE.name : press.specimen.name,
            (one) => {
              if (one === MADE) make(runtime, {});
              else if (one === NOTHING) press.clear();
              else press.load(CRUSHABLES.indexOf(one as Crushable));
            },
            'Con «A medida», cambia debajo la forma, el material y el tamaño.',
          ),
        ]),
    ...(isMade
      ? [
          choice('Forma', FORMS, made.form, ({ name }) => make(runtime, { form: name })),
          choice('De', STUFFS, made.stuff, ({ name }) => make(runtime, { stuff: name })),
          range('Ancho', made.wide, PRESS_SIZES, centimetres, (wide) => make(runtime, { wide })),
          ...(made.form === 'Esfera'
            ? []
            : [
                range('Alto', made.height, PRESS_SIZES, centimetres, (height) =>
                  make(runtime, { height }),
                ),
              ]),
        ]
      : []),
  ];
}
