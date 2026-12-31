/** Dónde sirve una tecla: a pie, construyendo, en un coche, con la palanca de un avión, con el mando de un dron o siempre. */
type Place = 'explore' | 'build' | 'drive' | 'pilot' | 'plane' | 'both';

interface KeyAction {
  readonly name: string;
  readonly place: Place;
  /** Tecla de entrada, por su posición en el teclado (`KeyboardEvent.code`). */
  readonly code: string;
}

/** Lo que se puede hacer con una tecla a elegir. Las de Ctrl, Esc, Supr y los números son fijas. */
export const KEY_ACTIONS = {
  forward: { name: 'Adelante', place: 'both', code: 'KeyW' },
  back: { name: 'Atrás', place: 'both', code: 'KeyS' },
  left: { name: 'Izquierda', place: 'both', code: 'KeyA' },
  right: { name: 'Derecha', place: 'both', code: 'KeyD' },
  mode: { name: 'Construir / explorar', place: 'both', code: 'Tab' },
  guide: { name: 'Ficha del componente', place: 'both', code: 'KeyH' },
  home: { name: 'Volver al laboratorio', place: 'both', code: 'KeyB' },
  play: { name: 'Iniciar o pausar', place: 'both', code: 'KeyP' },
  stop: { name: 'Detener', place: 'both', code: 'KeyO' },
  reset: { name: 'Reiniciar', place: 'both', code: 'KeyI' },
  weather: { name: 'Clima y luces', place: 'both', code: 'KeyN' },
  notebook: { name: 'Cuaderno', place: 'both', code: 'KeyK' },
  note: { name: 'Apuntar una medida', place: 'both', code: 'KeyJ' },
  calculator: { name: 'Calculadora', place: 'both', code: 'KeyY' },
  capture: { name: 'Hacer una foto', place: 'both', code: 'F2' },
  stats: { name: 'Rendimiento', place: 'both', code: 'F3' },

  jump: { name: 'Saltar; frenar y, volando, subir', place: 'explore', code: 'Space' },
  sprint: { name: 'Correr', place: 'explore', code: 'ShiftLeft' },
  parachute: { name: 'Paracaídas del coche', place: 'explore', code: 'KeyQ' },
  use: { name: 'Usar lo que miras', place: 'explore', code: 'KeyE' },
  flame: { name: 'Probar en el mechero', place: 'explore', code: 'KeyF' },
  swap: { name: 'Cambiar munición, placa o material', place: 'explore', code: 'KeyR' },
  chase: { name: 'Primera o tercera persona', place: 'explore', code: 'KeyV' },
  map: { name: 'Mapa', place: 'explore', code: 'KeyM' },
  headlights: { name: 'Faros del coche', place: 'explore', code: 'KeyL' },

  dive: { name: 'Volando, bajar el morro', place: 'drive', code: 'ShiftLeft' },
  rockets: { name: 'Encender cohetes y reactores', place: 'drive', code: 'KeyF' },
  look: { name: 'Volando, mirar alrededor', place: 'drive', code: 'KeyZ' },
  rewind: { name: 'Devolver la vagoneta a la salida', place: 'drive', code: 'KeyR' },

  turnLeft: { name: 'Girar a la izquierda', place: 'pilot', code: 'KeyQ' },
  turnRight: { name: 'Girar a la derecha', place: 'pilot', code: 'KeyE' },
  rise: { name: 'Subir', place: 'pilot', code: 'Space' },
  sink: { name: 'Bajar', place: 'pilot', code: 'ShiftLeft' },
  hook: { name: 'Abrir o cerrar el gancho', place: 'pilot', code: 'KeyF' },
  assist: { name: 'Vuelo manual, o con ayuda', place: 'pilot', code: 'KeyM' },
  view: { name: 'Ver desde el dron', place: 'pilot', code: 'KeyV' },
  release: { name: 'Soltar el mando', place: 'pilot', code: 'KeyX' },

  up: { name: 'Subir la cámara', place: 'build', code: 'KeyE' },
  down: { name: 'Bajar la cámara', place: 'build', code: 'KeyQ' },
  select: { name: 'Seleccionar', place: 'build', code: 'KeyV' },
  move: { name: 'Mover', place: 'build', code: 'KeyG' },
  rotate: { name: 'Rotar', place: 'build', code: 'KeyR' },
  scale: { name: 'Escalar', place: 'build', code: 'KeyT' },
  link: { name: 'Unir', place: 'build', code: 'KeyU' },
  cable: { name: 'Cable, tubería o correa', place: 'build', code: 'KeyC' },
  frame: { name: 'Encuadrar', place: 'build', code: 'KeyF' },
  snap: { name: 'Ajuste a la cuadrícula', place: 'build', code: 'KeyX' },
  magnet: { name: 'Imán de engranajes', place: 'build', code: 'KeyM' },
  space: { name: 'Ejes: mundo o pieza', place: 'build', code: 'KeyL' },

  // Las últimas: en los textos, una letra suelta es la de a pie o la de construir.
  replay: { name: 'Repetición a cámara lenta', place: 'explore', code: 'KeyT' },
  rudderLeft: { name: 'Timón a la izquierda', place: 'plane', code: 'KeyQ' },
  rudderRight: { name: 'Timón a la derecha', place: 'plane', code: 'KeyE' },
  chute: { name: 'Paracaídas del avión', place: 'plane', code: 'KeyC' },
  alight: { name: 'Bajar del avión', place: 'plane', code: 'KeyX' },
} as const satisfies Readonly<Record<string, KeyAction>>;

export type ActionId = keyof typeof KEY_ACTIONS;
/** Solo las que el jugador ha cambiado. */
export type KeyChanges = Readonly<Partial<Record<ActionId, string>>>;

export const actionIds = Object.keys(KEY_ACTIONS) as ActionId[];

export const codeOf = (action: ActionId, changes: KeyChanges): string =>
  changes[action] ?? KEY_ACTIONS[action].code;

/** Las usa el juego para algo fijo, el navegador o el sistema. */
const RESERVED =
  /^(Escape|Enter|NumpadEnter|Delete|Backspace|Digit\d|Arrow.*|Control.*|Alt.*|Meta.*|ContextMenu|F5|F11|F12|)$/;

export const isAssignable = (code: string) => !RESERVED.test(code);

const meet = (a: ActionId, b: ActionId) => {
  const [first, second]: Place[] = [KEY_ACTIONS[a].place, KEY_ACTIONS[b].place];
  // En un avión valen también las del coche.
  const isCar = [first, second].includes('drive') && [first, second].includes('plane');
  return first === second || first === 'both' || second === 'both' || isCar;
};

/**
 * Da una tecla a una acción. Si ya la usaba otra que sirve en el mismo sitio, se la cambia por la
 * suya; y si esa choca a su vez con una tercera, también. Solo se intercambian dos teclas, así que
 * al acabar no puede quedar ninguna repetida.
 */
export function assignKey(changes: KeyChanges, action: ActionId, code: string): KeyChanges {
  const previous = codeOf(action, changes);
  if (code === previous || !isAssignable(code)) return changes;
  const moved = new Set<ActionId>([action]);
  // Lo que se añade mientras se recorre también se visita.
  for (const one of moved) {
    const wanted = codeOf(one, changes) === previous ? code : previous;
    for (const other of actionIds) {
      if (meet(one, other) && codeOf(other, changes) === wanted) moved.add(other);
    }
  }
  const next: Partial<Record<ActionId, string>> = { ...changes };
  for (const one of moved) {
    const swapped = codeOf(one, changes) === previous ? code : previous;
    if (swapped === KEY_ACTIONS[one].code) delete next[one];
    else next[one] = swapped;
  }
  return next;
}

const NAMES: Readonly<Record<string, string>> = {
  Space: 'Espacio',
  ShiftLeft: 'Mayús',
  ShiftRight: 'Mayús der.',
  CapsLock: 'Bloq Mayús',
  Backquote: 'º',
  Minus: "'",
  Equal: '¡',
  BracketLeft: '`',
  BracketRight: '+',
  Semicolon: 'Ñ',
  Quote: '´',
  Backslash: 'Ç',
  IntlBackslash: '<',
  Comma: ',',
  Period: '.',
  Slash: '-',
  Insert: 'Insert',
  Home: 'Inicio',
  End: 'Fin',
  PageUp: 'Re Pág',
  PageDown: 'Av Pág',
};

/** Como se lee en un teclado español. */
export const keyName = (code: string): string =>
  NAMES[code] ?? code.replace(/^Key/, '').replace(/^Numpad/, 'Num ');

/**
 * Los textos nombran las teclas de entrada: «pulsa C», «con E», «tecla P». Aquí se cambian por las
 * que ha elegido el jugador. Una misma letra con dos usos es la de usar cosas a pie.
 */
export function withKeys(text: string, changes: KeyChanges): string {
  return text.replace(
    /(tecla|[Pp]ulsa|[Cc]on) ([A-Z]|Tab)(?=[\s.,;:)]|$)(?! =)/g,
    (whole, verb: string, name: string) => {
      const action = actionIds.find((id) => keyName(KEY_ACTIONS[id].code) === name);
      return action ? `${verb} ${keyName(codeOf(action, changes))}` : whole;
    },
  );
}
