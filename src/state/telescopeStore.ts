import { create } from 'zustand';
import type { SkyBody } from './skySearch';
import { settleOn, WANDERERS } from './skySearch';
import { fieldOf, isGlobe, POWERS, sightOf } from '@/systems/astronomy/telescope';
import { MOON_COUNT } from '@/systems/astronomy/moons';
import { opticsOf, TUBES } from '@/systems/astronomy/optics';
import { changeSky, usePlanetarium } from './planetariumStore';
import { enterBuild, enterExplore } from './sessionStore';
import { stepEyepiece, useRig } from './rigStore';
import { bestPower } from './telescopeNotes';

interface Telescope {
  readonly open: boolean;
  readonly target: SkyBody;
  /** Índice en POWERS. */
  readonly power: number;
  /** rad que se ha apartado del centro de lo que se mira, a la derecha y arriba. */
  readonly offset: readonly [number, number];
  /** Se mira el mapa que hizo una sonda, no lo que se ve desde la Tierra. */
  readonly close: boolean;
  /** Lo que se ha tenido que cambiar para verlo. */
  readonly notice: string | null;
}

const LUNA = WANDERERS[1]!;

export const useTelescope = create<Telescope>(() => ({
  open: false,
  target: LUNA,
  power: 0,
  offset: [0, 0],
  close: false,
  notice: null,
}));

/** Apunta a algo. Si ahora no está en el cielo, se va a la hora en que se ve mejor. */
export function aimTelescope(target: SkyBody): void {
  const settled = settleOn(target);
  if (!settled.isSeen) {
    useTelescope.setState({ notice: settled.notice });
    return;
  }
  useTelescope.setState({
    target,
    power: bestPower(target),
    offset: [0, 0],
    close: false,
    notice: settled.notice,
  });
}

/** Lo que se ve ahora con el telescopio de uno; null si no se mira por él. */
export function viewThroughMine() {
  const { open, target, close } = useTelescope.getState();
  const { mine, rig } = useRig.getState();
  return open && mine && !close ? { target: target.name, rig } : null;
}

export function openTelescope(): void {
  // Hace falta el cursor para los mandos.
  enterBuild();
  changeSky({ from: null });
  useTelescope.setState({ open: true });
  aimTelescope(useTelescope.getState().target);
}

export function closeTelescope(): void {
  useTelescope.setState({ open: false, notice: null });
  enterExplore();
}

export const toggleClose = () => useTelescope.setState(({ close }) => ({ close: !close }));

/** Lo que tarda en volver cada estrella al mismo sitio del cielo, en días. */
const STAR_DAY = 0.99727;

/** A la noche siguiente, con las estrellas donde estaban: lo que se haya movido es del sistema solar. */
export const nextNight = () =>
  changeSky({ days: usePlanetarium.getState().days + STAR_DAY, pace: 0 });

export function choosePower(power: number): void {
  const next = Math.min(Math.max(power, 0), POWERS.length - 1);
  useTelescope.setState({ power: next, close: false });
}

/** rad del centro al borde del campo, con el telescopio que se use. */
export function fieldNow(): number {
  const { mine, rig } = useRig.getState();
  return mine ? opticsOf(rig).field : fieldOf(POWERS[useTelescope.getState().power]!);
}

/** Hacia dónde queda la imagen: -1, del revés. */
export function flipNow(): readonly [number, number] {
  const { mine, rig } = useRig.getState();
  return mine && !useTelescope.getState().close ? TUBES[rig.tube].flip : [1, 1];
}

/** El ocular siguiente, o el anterior. */
export function stepPower(step: number): void {
  if (!useRig.getState().mine) return choosePower(useTelescope.getState().power + step);
  stepEyepiece(step);
  useTelescope.setState({ close: false });
}

/** m del planeta a Calisto, y algo más que a Titán. */
const MOONS_REACH = 1.9e9;

/** rad que puede apartarse: hasta ver el borde del astro, y un poco más. */
function limitOf({ name, far }: SkyBody, field: number): number {
  const { days, place } = usePlanetarium.getState();
  const sight = isGlobe(name) ? sightOf(name, days, place) : null;
  // Con lunas, hasta la más lejana de las que se ven bien.
  const own = !sight ? 0 : name in MOON_COUNT ? MOONS_REACH / sight.distance : sight.size;
  // Las fotos de lo lejano acaban a medio grado.
  return far ? Math.max(fieldOf(POWERS[0]) - field, 0) : own + field * 0.8;
}

/** Mueve la vista esos rad, hacia donde se ve en ella. */
export function nudgeTelescope(right: number, up: number): void {
  const { offset, target } = useTelescope.getState();
  if (useTelescope.getState().close) return;
  const limit = limitOf(target, fieldNow());
  const [flipX, flipY] = flipNow();
  const [x, y] = [offset[0] + right * flipX, offset[1] + up * flipY];
  const far = Math.hypot(x, y);
  const k = far > limit ? limit / far : 1;
  useTelescope.setState({ offset: [x * k, y * k] });
}

export const centerTelescope = () => useTelescope.setState({ offset: [0, 0] });
