import type { Vec3 } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import type { Ammo } from './ballistics/data';
import type { GasKind } from './types';

/**
 * Lo que es un aparato: algo que mide o que hace un experimento por dentro, y lo cuenta en su
 * pantalla. En m y en el sistema de la pieza, salvo lo que se dice. Cada clase tiene su
 * comportamiento en `systems/apparatus`.
 */
export type ApparatusModel =
  /** Pesa lo que tiene encima. `limit` y `step` en kg; `half`, medio lado de su plato. */
  | {
      readonly kind: 'scale';
      readonly limit: number;
      readonly step: number;
      readonly top: number;
      readonly half: number;
    }
  /** N con los que tiran las cuerdas atadas a él. */
  | { readonly kind: 'dynamometer'; readonly limit: number }
  /** Rayo entre dos brazos que cronometra lo que lo corta. `flag`: m que mide lo que pasa. */
  | {
      readonly kind: 'photogate';
      readonly from: Vec3;
      readonly to: Vec3;
      readonly flag: number;
      readonly shows: 'time' | 'speed' | 'period' | 'since';
    }
  | { readonly kind: 'multimeter'; readonly mode: 'voltage' | 'current' | 'resistance' }
  /** Vatímetro de pinza: abraza el cable que salga más cerca. */
  | { readonly kind: 'clamp' }
  /** Sus cazoletas giran con el viento, y su veleta se vuelve hacia él. Las formas, respecto a `hub`. */
  | {
      readonly kind: 'anemometer';
      readonly hub: Vec3;
      /** m del eje a las cazoletas. */
      readonly arm: number;
      readonly cups: readonly PlacedShape[];
      readonly vane: readonly PlacedShape[];
    }
  /** Lo que producen y gastan los que están unidos a un cuadro eléctrico. */
  | { readonly kind: 'switchboard' }
  /** `burner` y `power` en W, `limit` en bar. */
  | {
      readonly kind: 'steamPlant';
      readonly burner: number;
      readonly litres: number;
      readonly celsius: number;
      readonly limit: number;
      readonly power: number;
    }
  /** Presión del líquido, o del aire, en la punta. */
  | { readonly kind: 'manometer'; readonly tip: Vec3 }
  /** m hasta lo que tiene delante, a lo largo de +X. */
  | { readonly kind: 'rangefinder'; readonly from: Vec3; readonly range: number }
  /** `face`: altura de su esfera. */
  | { readonly kind: 'compass'; readonly radius: number; readonly face: number }
  | {
      readonly kind: 'filings';
      readonly width: number;
      readonly depth: number;
      readonly face: number;
    }
  | { readonly kind: 'teslameter'; readonly tip: Vec3 }
  /** `start`: parte del aire normal que lleva al empezar. `flow`: m³/s de su bomba. */
  | {
      readonly kind: 'belljar';
      readonly radius: number;
      readonly bottom: number;
      readonly top: number;
      readonly start: number;
      readonly flow: number;
    }
  /** `capacity` en L; `area`, la de su émbolo. */
  | {
      readonly kind: 'syringe';
      readonly radius: number;
      readonly length: number;
      readonly capacity: number;
      readonly area: number;
    }
  | {
      readonly kind: 'bottle';
      readonly gas: GasKind;
      readonly litres: number;
      readonly bar: number;
      readonly mouth: Vec3;
    }
  /** `displacement`: m³ de vapor por vuelta. `power` en W, `limit` en bar. */
  | {
      readonly kind: 'steam';
      readonly displacement: number;
      readonly power: number;
      readonly litres: number;
      readonly celsius: number;
      readonly limit: number;
    }
  /** `pitch` en Hz; `reach`, a qué altura están sus puntas. */
  | { readonly kind: 'fork'; readonly pitch: number; readonly reach: number }
  | { readonly kind: 'speaker'; readonly level: number; readonly face: number }
  | { readonly kind: 'microphone'; readonly tip: Vec3 }
  /** `tension` en N y `density` en g/m. */
  | {
      readonly kind: 'string';
      readonly length: number;
      readonly tension: number;
      readonly density: number;
    }
  | { readonly kind: 'tube'; readonly length: number; readonly radius: number }
  /** `cell`: m que mide cada celda de su agua. */
  | {
      readonly kind: 'tank';
      readonly scene: 'point' | 'pair' | 'plane' | 'slit' | 'slits' | 'shelf' | 'mirror';
      readonly width: number;
      readonly cell: number;
      readonly face: number;
    }
  /** `tube`: mL que caben en cada tubo. */
  | { readonly kind: 'electrolysis'; readonly liquid: 'water' | 'copper'; readonly tube: number }
  /** Posiciones de sus dos metales en METAL_CELLS. */
  | {
      readonly kind: 'cell';
      readonly left: number;
      readonly right: number;
      readonly height: number;
    }
  /** `strength`: de 0 a 1, el alcohol que lleva. */
  | {
      readonly kind: 'still';
      readonly millilitres: number;
      readonly strength: number;
      readonly power: number;
      readonly height: number;
    }
  | {
      readonly kind: 'crystals';
      readonly salt: number;
      readonly way: 'slow' | 'fast' | 'dry';
      readonly height: number;
    }
  | {
      readonly kind: 'paper';
      readonly ink: number;
      readonly length: number;
      readonly height: number;
    }
  /** `material`: su posición en STRENGTHS. */
  | {
      readonly kind: 'press';
      readonly material: number;
      readonly pulls: boolean;
      readonly height: number;
    }
  | {
      readonly kind: 'shaker';
      readonly amplitude: number;
      readonly quake: boolean;
      readonly width: number;
    }
  | {
      readonly kind: 'tower';
      readonly floors: number;
      readonly frame: number;
      readonly damper: boolean;
      readonly height: number;
    }
  | { readonly kind: 'seismograph' }
  | {
      readonly kind: 'microscope';
      readonly sample: 'onion' | 'blood' | 'pond' | 'leaf' | 'bacteria';
      readonly height: number;
    }
  | {
      readonly kind: 'dish';
      readonly radius: number;
      readonly celsius: number;
      readonly antibiotic: boolean;
    }
  /** `light`: horas al día. `water`: de 0 a 1. */
  | {
      readonly kind: 'plant';
      readonly species: number;
      readonly light: number;
      readonly water: number;
      readonly sideways: boolean;
      readonly radius: number;
    }
  | { readonly kind: 'waterweed'; readonly carbon: number; readonly height: number }
  | {
      readonly kind: 'source';
      readonly isotope: number;
      readonly becquerels: number;
      /** m del centro a la cápsula. */
      readonly top: number;
      readonly radius: number;
    }
  | { readonly kind: 'geiger'; readonly tip: Vec3; readonly window: number }
  | {
      readonly kind: 'shield';
      readonly material: number;
      readonly millimetres: number;
      readonly height: number;
      readonly thick: number;
    }
  | { readonly kind: 'cloud'; readonly side: number; readonly face: number }
  /** `gap` en mm y `wave` en nm. */
  | {
      readonly kind: 'slits';
      readonly gap: number;
      readonly wave: number;
      readonly watched: boolean;
      readonly width: number;
    }
  | {
      readonly kind: 'photocell';
      readonly metal: number;
      readonly light: number;
      readonly width: number;
    }
  /** `charge`: parte de la velocidad normal de esa munición. `reach`: m de su banco. */
  | {
      readonly kind: 'gun';
      readonly round: Ammo;
      /** De la bala, y veces su calibre que mide de largo. */
      readonly color: string;
      readonly slender: number;
      /** kg que arden; 0, la empuja aire. */
      readonly powder: number;
      readonly charge: number;
      readonly muzzle: Vec3;
      readonly reach: number;
      readonly height: number;
    }
  /** `height`: lado de la placa; `lift`, su centro; `whole`, con el pie. */
  | {
      readonly kind: 'target';
      readonly plate: number;
      readonly millimetres: number;
      readonly height: number;
      readonly lift: number;
      readonly whole: number;
    }
  | {
      readonly kind: 'chronograph';
      readonly width: number;
      readonly height: number;
      readonly lift: number;
    }
  | {
      readonly kind: 'pendulum';
      readonly size: number;
      readonly kilograms: number;
      readonly length: number;
      readonly lift: number;
      /** De dónde cuelga. */
      readonly top: number;
    }
  | {
      readonly kind: 'fireTest';
      readonly lining: number;
      readonly millimetres: number;
      readonly height: number;
    }
  | { readonly kind: 'charge'; readonly grams: number; readonly radius: number }
  | { readonly kind: 'pressureGauge'; readonly height: number }
  | { readonly kind: 'dummy'; readonly height: number; readonly posture: number }
  | { readonly kind: 'particles'; readonly side: number; readonly gas: GasKind };

/** V con los que un multímetro prueba una resistencia, y los Ω que lleva dentro. */
export const PROBE_VOLTS = 1;
export const PROBE_OHMS = 100;

export type ApparatusKind = ApparatusModel['kind'];

/** Pantalla en la que un aparato cuenta lo que mide. Sin girar, mira hacia +Z. */
export interface PanelModel {
  readonly position: Vec3;
  readonly width: number;
  readonly height: number;
  /** rad que se inclina hacia atrás. */
  readonly tilt?: number;
  /** También por detrás, en −Z: la pieza apunta a algún lado, y se lee se ponga como se ponga. */
  readonly both?: true;
}
