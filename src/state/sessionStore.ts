import { create } from 'zustand';
import type { TunerId } from '@/game/level/types';
import type { Vec3 } from '@/core/math';
import type { EntityId, PartParams } from '@/entities/types';
import type { JumpReading } from '@/systems/vehicles/Jump';
import type { RingsReading } from '@/systems/vehicles/Rings';
import type { SledReading } from '@/systems/vehicles/Sled';
import type { SprintReading } from '@/systems/vehicles/Sprint';

export const DOOR = Symbol('persiana');
export const GATE = Symbol('puerta de la valla');

export interface FrameStats {
  fps: number;
  drawCalls: number;
  triangles: number;
  position: Vec3;
}

/** Lo que marca el cuadro de un coche, en m, s, L y rad/s. */
export interface Dash {
  speed: number;
  distance: number;
  /** Los motores que lleva puestos. */
  motors: readonly ('petrol' | 'electric')[];
  spin: number;
  choked: boolean;
  /** Gasolina: L gastados, L/s de ahora, y lo que queda en su depósito. */
  used: number;
  burning: number;
  fuel: number;
  capacity: number;
  /** Batería: J gastados, W de ahora, y su carga, de 0 a 1; null si no está unida. */
  energy: number;
  watts: number;
  charge: number | null;
  /** Combustible de sus cohetes, de 0 a 1; null si no lleva. */
  rockets: number | null;
  /** Vueltas de sus motores a reacción, de 0 a 1; null si no lleva. */
  jets: number | null;
  propellers: number;
  parachutes: number;
  /** null si no lleva alas. `altitude` en m, `climb` en m/s. */
  flight: {
    readonly altitude: number;
    readonly climb: number;
    readonly stalled: boolean;
    readonly lacks: 'tail' | 'ailerons' | null;
  } | null;
  /** El cronómetro de la recta; null fuera de ella. */
  sprint: SprintReading | null;
  /** Lo que mide la rampa; null fuera de su pista. */
  jump: JumpReading | null;
}

/** Una pieza a la que se apunta: °C en ese punto, y los de dentro si son otros. */
export interface Heated {
  name: string;
  celsius: number;
  inside: number | null;
  /** Lo de dentro es el líquido que lleva, y no su interior. */
  holdsLiquid: boolean;
  burning: boolean;
  /** Cuánto se ha fundido, si ha empezado. */
  melted: string | null;
}

export interface DroneDash {
  altitude: number;
  climb: number;
  speed: number;
  charge: number | null;
  watts: number;
  left: number;
  rotors: number;
  working: number;
  supply: number;
  strength: number;
  flying: boolean;
  manual: boolean;
  hook: boolean | null;
}

/** En m y grados de brújula. */
export interface Nav {
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  /** m de altura sobre el patio. */
  readonly height: number;
  readonly isOutdoors: boolean;
  /** A pie, o en algo que se conduce o se pilota. */
  readonly isRiding: boolean;
}

/** Estado efímero de la sesión: no se guarda con el laboratorio. */
interface SessionState {
  /** La escena y la física están listas. */
  ready: boolean;
  /** explore: primera persona con el ratón capturado. build: cámara libre con cursor. */
  mode: 'explore' | 'build';
  /** false: se muestra la portada (o la pausa). */
  active: boolean;
  /** Lo que el jugador tiene delante y puede accionar: una máquina o la persiana. */
  aimed: EntityId | typeof DOOR | typeof GATE | null;
  /** Persiana abierta, o abriéndose. */
  doorOpen: boolean;
  /** Lo mismo, la puerta de la valla. */
  gateOpen: boolean;
  /** Aumenta cada vez que se pide volver a la entrada de la nave. */
  returns: number;
  /** A dónde lleva el último viaje: null, a la entrada. */
  destination: Destination | null;
  /** Aumentos con los que se mira a pie; 1, sin acercar. */
  zoom: number;
  /** Lo que se mira está estropeado: lo primero es arreglarlo. */
  aimedBroken: boolean;
  /** Lo que se mira pide gasolina: un motor vacío o un bidón empezado. */
  aimedEmpty: boolean;
  /** Lo que marca el eje del motor que se mira; null si no es un motor en marcha. */
  aimedSpin: string | null;
  /** Sólido cuyo frasco se tiene en la mano, por su índice en SUBSTANCES. */
  jar: number | null;
  /** Tipo del termómetro que se lleva en la mano. */
  meter: string | null;
  /** Ajustes del soplete que se lleva en la mano; null si no se lleva. */
  torch: PartParams | null;
  /** Ajustes del extintor que se lleva en la mano; null si no se lleva. */
  extinguisher: PartParams | null;
  /** Ajustes del cañón que se lleva en la mano; null si no se lleva. */
  gun: PartParams | null;
  /** La pieza de la que es copia: lo que se le cambie a ella le llega. */
  gunFrom: EntityId | null;
  /** De dónde ha salido la herramienta que se lleva: la pieza, o su soporte en la mesa. */
  taken: string | null;
  /** Lo que se tiene delante con el soplete en la mano. */
  heated: Heated | null;
  /** g que se echan de cada vez; null, una cucharada a la medida del recipiente. */
  dose: number | null;
  /** Última cucharada: en qué recipiente, de qué y cuándo (ms). */
  spoonful: { readonly id: EntityId; readonly substance: number; readonly since: number } | null;
  /** Nombre del recipiente que se lleva en la mano. */
  held: string | null;
  /** Nombre de la pieza que se lleva con las pinzas. */
  gripped: string | null;
  /** Lo que se mira es un molde con el metal ya duro. */
  aimedCast: boolean;
  /** Lo que se lleva es un crisol con metal líquido, y lo que se mira puede recibirlo. */
  poursMetal: boolean;
  /** Lo que se mira cabe en las pinzas: E lo coge. */
  aimedLoose: boolean;
  /** Lo que se mira es un recipiente: E lo coge o, con otro en la mano, le vierte lo que lleva. */
  aimedVessel: boolean;
  /** Lo que da el enchufe que se mira, la gasolina que queda o lo que tiene un recipiente. */
  aimedInfo: string | null;
  /** Faros encendidos o apagados a mano; null: solos, de noche o con lluvia. */
  headlights: boolean | null;
  /** El jugador va conduciendo. */
  dash: Dash | null;
  /** Circuito de aros, y con qué se vuela; null si no se está en él. */
  rings: (RingsReading & { readonly craft: string }) | null;
  /** Prueba de la vagoneta, y de cuál es; null si no hay ninguna. */
  sled:
    (SledReading & { readonly id: string; readonly sled: string; readonly aboard: boolean }) | null;
  /** Vagoneta que se sigue desde fuera mientras corre sola; null, la vista es la del jugador. */
  chasing: string | null;
  /** Palanca de gas de lo que se pilota con el ratón, de 0 a 1; null si se lleva con teclas. */
  gas: number | null;
  /** La palanca de un avión, de -1 a 1: a la derecha y hacia uno; null si no se lleva así. */
  stick: { readonly x: number; readonly y: number } | null;
  /** Dónde está y hacia dónde va quien juega, o lo que lleva. */
  nav: Nav | null;
  /** El mapa grande está abierto. */
  mapOpen: boolean;
  /** La calculadora está abierta: a pie, el ratón queda libre y las teclas son suyas. */
  calculating: boolean;
  /** La máquina cuyos ajustes están abiertos: se sigue a pie, con el ratón libre. */
  tuning: TunerId | null;
  /** Lo que cuenta el dron que se pilota; null sin el mando. `hook`: cerrado, o null si no lleva. */
  drone: DroneDash | null;
  /** Se mira desde el propio dron. */
  onboard: boolean;
  /** Componente cuya ficha se enseña: el señalado en la biblioteca o, a pie, el que se mira. */
  studied: string | null;
  /** Al construir, la ficha de lo elegido se queda abierta. */
  guideOpen: boolean;
  /** Elemento que se prueba en la llama del mechero, y desde cuándo (ms). */
  flame: { readonly element: number; readonly since: number } | null;
  /** Lo que hace E con el puesto del escenario que se mira a pie: el almacén, un frasco. */
  stationAction: string | null;
  /** Número atómico de la casilla de la tabla periódica que se mira a pie. */
  aimedElement: number | null;
  /** Elemento cuya ficha se lee; a pie sigue al que se mira. */
  element: number | null;
  /** Aviso que se muestra unos segundos. */
  notice: string | null;
  /** Se ha pedido una captura. */
  capturing: boolean;
  pointerLockFailed: boolean;
  statsVisible: boolean;
  stats: FrameStats | null;
}

export const useSessionStore = create<SessionState>()(() => ({
  ready: false,
  mode: 'explore',
  active: false,
  aimed: null,
  doorOpen: false,
  gateOpen: false,
  returns: 0,
  destination: null,
  zoom: 1,
  aimedBroken: false,
  aimedEmpty: false,
  aimedSpin: null,
  jar: null,
  meter: null,
  torch: null,
  taken: null,
  heated: null,
  extinguisher: null,
  gun: null,
  gunFrom: null,
  dose: null,
  spoonful: null,
  held: null,
  gripped: null,
  aimedLoose: false,
  aimedCast: false,
  poursMetal: false,
  aimedVessel: false,
  aimedInfo: null,
  headlights: null,
  dash: null,
  rings: null,
  sled: null,
  chasing: null,
  gas: null,
  stick: null,
  nav: null,
  mapOpen: false,
  calculating: false,
  tuning: null,
  drone: null,
  onboard: false,
  studied: null,
  guideOpen: false,
  aimedElement: null,
  element: null,
  stationAction: null,
  flame: null,
  notice: null,
  capturing: false,
  pointerLockFailed: false,
  statsVisible: false,
  stats: null,
}));

/** Un sitio al que ir, y hacia dónde mirar al llegar. */
export interface Destination {
  readonly position: Vec3;
  readonly yaw: number;
  readonly pitch: number;
}

/** Las teclas y el ratón mueven a quien juega. */
export const isInControl = (state: SessionState) =>
  isExploring(state) && !state.calculating && state.tuning === null;

export const isExploring = ({ mode, active }: SessionState) => active && mode === 'explore';

export function enterBuild(): void {
  useSessionStore.setState(({ gun, taken }) => ({
    mode: 'build',
    active: true,
    pointerLockFailed: false,
    zoom: 1,
    studied: null,
    tuning: null,
    // Construyendo, cada herramienta está en su sitio. El cañón espera: se va a cambiar y se vuelve.
    ...{ torch: null, extinguisher: null, meter: null, taken: gun ? taken : null },
  }));
  // El estado cambia antes de soltar el ratón: así no se interpreta como una pausa.
  if (document.pointerLockElement) document.exitPointerLock();
}

/** El modo cambia cuando el navegador confirma la captura (ver usePointerLock). */
export function enterExplore(): void {
  // Los navegadores antiguos no devuelven promesa; el fallo llega por pointerlockerror.
  Promise.resolve(document.body.requestPointerLock()).catch(reportPointerLockFailure);
}

/** Abre los ajustes de una máquina, como la calculadora: sin moverse del sitio. */
export function openTuner(tuning: TunerId): void {
  useSessionStore.setState({ tuning });
  if (document.pointerLockElement) document.exitPointerLock();
}

/** Abre la calculadora, o la cierra. A pie se sigue donde se estaba, con el ratón libre mientras. */
export function toggleCalculator(): void {
  const state = useSessionStore.getState();
  if (!state.active) return;
  if (!state.calculating) {
    // Antes de soltar el ratón: así no se interpreta como una pausa.
    useSessionStore.setState({ calculating: true });
    if (document.pointerLockElement) document.exitPointerLock();
  } else if (isExploring(state)) enterExplore();
  else useSessionStore.setState({ calculating: false });
}

export function reportPointerLockFailure(): void {
  useSessionStore.setState({
    ...{ active: false, calculating: false, tuning: null, pointerLockFailed: true },
  });
}

export const toggleDoor = () =>
  useSessionStore.setState(({ doorOpen }) => ({ doorOpen: !doorOpen }));

export const toggleGate = () =>
  useSessionStore.setState(({ gateOpen }) => ({ gateOpen: !gateOpen }));

/** Lleva al jugador, y la cámara de construir, a la entrada de la nave. */
export const returnToLab = () =>
  useSessionStore.setState(({ active, returns }) =>
    active ? { returns: returns + 1, destination: null, zoom: 1 } : {},
  );

/** Lleva al jugador a un sitio, a pie. */
export function travelTo(destination: Destination): void {
  useSessionStore.setState(({ returns }) => ({ returns: returns + 1, destination, zoom: 1 }));
  enterExplore();
}

export const toggleGuide = () =>
  useSessionStore.setState(({ guideOpen }) => ({ guideOpen: !guideOpen }));

export const pause = () => useSessionStore.setState({ active: false });

/** Abre la ficha de un elemento, o la cierra con null. */
export const readElement = (element: number | null) => useSessionStore.setState({ element });

/** Pone una sal del elemento en la llama del mechero de la mesa de química. */
export const testFlame = (element: number) =>
  useSessionStore.setState({ flame: { element, since: performance.now() } });
