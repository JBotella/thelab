import { create } from 'zustand';
import { AMMO, PROJECTILES, TIPS } from '@/entities/ballistics/data';
import { loadOf, usualOf, type LoadKey } from '@/entities/ballistics/load';
import { maxOf } from '@/entities/limits';
import { getPart } from '@/entities/registry';
import type { PartParams } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { choice, digits, range, unit, type RigSetting } from '@/game/runtime/rigs/Rig';
import { useSessionStore } from './sessionStore';
import { useSettingsStore } from './settingsStore';

/** Lo que ha hecho el último disparo del cañón de mano; null si aún no se ha disparado. */
export const useHandGun = create<{
  readonly shots: number;
  readonly metres: number | null;
  readonly result: string | null;
}>()(() => ({ shots: 0, metres: null, result: null }));

const TYPE = 'ballistics.gun';
/** Lo que es de cada munición: al cambiarla, vuelve a ser como viene. */
const FRESH = { grams: 0, calibre: 0, powder: 0, barrel: 0, projectile: 0, tip: 0 } as const;
const change = (params: PartParams, changes: Partial<PartParams>) =>
  useSessionStore.setState({ gun: { ...params, ...changes } as PartParams });

/** Pasa a la munición siguiente, o a la anterior. */
export function changeAmmo(way: 1 | -1): void {
  const { gun } = useSessionStore.getState();
  if (!gun) return;
  change(gun, { ...FRESH, ammo: (gun.ammo! + way + AMMO.length) % AMMO.length });
}

/** Lo que se ajusta en el que se lleva en la mano: lo mismo que en el fijo. */
export function gunSettings(runtime: GameRuntime): readonly RigSetting[] {
  void runtime;
  const { gun } = useSessionStore.getState();
  if (!gun) return [];
  const { preset, ammo, projectile } = loadOf(gun);
  const usual = usualOf(preset);
  const now = (key: LoadKey) => gun[key] || usual[key];
  const { limits } = useSettingsStore.getState();
  const specs = getPart(TYPE).params;
  const most = (key: string) =>
    maxOf(
      TYPE,
      specs.find((spec) => spec.key === key)!,
      limits,
    );
  const knob = (label: string, key: LoadKey, name: string, min: number, step: number) =>
    range(
      label,
      now(key),
      [min, Math.max(most(key), now(key)), step],
      unit(name, step < 1 ? 1 : 0),
      (value) => change(gun, { [key]: value }),
    );
  const speed = ammo.speed * (gun.charge! / 100);
  return [
    choice('Munición', AMMO, preset.name, (one) =>
      change(gun, { ...FRESH, ammo: AMMO.indexOf(one) }),
    ),
    range(
      'Velocidad',
      gun.charge!,
      [10, most('charge'), 5],
      unit('%'),
      (charge) => change(gun, { charge }),
      `Sale a ${digits(speed)} m/s, con ${digits((ammo.mass * speed ** 2) / 2)} J.`,
    ),
    knob('Peso de la bala', 'grams', 'g', 0.1, 0.1),
    knob('Calibre', 'calibre', 'mm', 1, 0.1),
    ...(preset.powder > 0
      ? [knob('Pólvora', 'powder', 'g', 0.1, 0.1), knob('Largo del cañón', 'barrel', 'mm', 20, 10)]
      : []),
    choice('Bala de', PROJECTILES, projectile.name, (one) =>
      // Del mismo tamaño: lo que cambia es lo que pesa.
      change(gun, {
        projectile: PROJECTILES.indexOf(one) + 1,
        grams: (now('grams') * one.density) / projectile.density,
      }),
    ),
    choice('Punta', TIPS, TIPS[now('tip') - 1]!.name, (one) =>
      change(gun, { tip: TIPS.indexOf(one) + 1 }),
    ),
  ];
}
