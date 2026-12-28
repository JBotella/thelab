import { useEffect, useState } from 'react';
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import type { Vec3 } from '@/core/math';
import { directionOf } from '@/systems/astronomy/ephemeris';

/** Catálogo de `sky.json`. Las estrellas van de cuatro en cuatro: posición (°), magnitud y color. */
export interface SkyData {
  readonly stars: readonly number[];
  readonly named: readonly (readonly [string, number, number])[];
  readonly figures: readonly {
    readonly name: string;
    /** 1: de las que todo el mundo conoce. */
    readonly rank: number;
    readonly at: readonly [number, number];
    readonly lines: readonly (readonly (readonly [number, number])[])[];
  }[];
}

let loading: Promise<SkyData> | undefined;

/** El catálogo, que se carga la primera vez que hace falta. */
export function useSkyData(isWanted: boolean): SkyData | null {
  const [data, setData] = useState<SkyData | null>(null);
  useEffect(() => {
    if (!isWanted || data) return;
    let alive = true;
    loading ??= import('@/systems/astronomy/sky.json').then(
      (file) => file.default as unknown as SkyData,
    );
    void loading.then((loaded) => {
      if (alive) setData(loaded);
    });
    return () => {
      alive = false;
    };
  }, [isWanted, data]);
  return data;
}

export interface SkyPoint {
  readonly at: Vec3;
  readonly mag: number;
  readonly color: Color;
}

/** Color de una estrella por su índice B−V: azul la más caliente, anaranjada la más fría. */
function starColor(bv: number): Color {
  const stops = ['#9fbcff', '#cfdcff', '#fff8f0', '#ffe3b0', '#ffc07a', '#ff9d5c'];
  const at = Math.min(Math.max((bv + 0.3) / 0.42, 0), stops.length - 1.001);
  const low = Math.floor(at);
  return new Color(stops[low]).lerp(new Color(stops[low + 1]), at - low);
}

/** Las que brillan más que esa magnitud, que es menor cuanto más brillan. */
export function starsOf({ stars }: SkyData, faintest = Infinity): SkyPoint[] {
  const found: SkyPoint[] = [];
  for (let i = 0; i < stars.length; i += 4) {
    const [ascension, declination, mag, bv] = stars.slice(i, i + 4) as [
      number,
      number,
      number,
      number,
    ];
    if (mag <= faintest)
      found.push({ at: directionOf(ascension, declination), mag, color: starColor(bv) });
  }
  return found;
}

export function pointsOf(items: readonly SkyPoint[]): BufferGeometry {
  const geometry = new BufferGeometry();
  const set = (name: string, values: number[], size: number) =>
    geometry.setAttribute(name, new Float32BufferAttribute(values, size));
  set(
    'position',
    items.flatMap(({ at }) => at),
    3,
  );
  set(
    'magnitude',
    items.map(({ mag }) => mag),
    1,
  );
  set(
    'color',
    items.flatMap(({ color }) => color.toArray()),
    3,
  );
  return geometry;
}

export function linesOf(paths: readonly (readonly Vec3[])[]): BufferGeometry {
  const positions = paths.flatMap((path) =>
    path.slice(1).flatMap((end, i) => [...path[i]!, ...end]),
  );
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  return geometry;
}

export const figuresOf = ({ figures }: SkyData): BufferGeometry =>
  linesOf(figures.flatMap(({ lines }) => lines.map((line) => line.map((p) => directionOf(...p)))));
