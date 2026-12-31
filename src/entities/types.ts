import type { Bounds } from '@/core/geometry';
import type { Transform, Vec3 } from '@/core/math';
import type { PlacedShape, Shape } from '@/core/shapes';
import type { Profile } from '@/core/shell';
import type { SimulationRules } from './simulation';
import type { GearSize } from '@/core/gear';
import type { ApparatusModel, PanelModel } from './apparatus';
import type { CoilModel, MagnetModel, StraightWire } from './magnets';
import type { PlanetLook } from './astronomy';
import type { MaterialId } from '@/materials/catalog';
import type { ConnectionId, ConnectionRecord } from './connections';
import type { SketchKind } from './sketch';
import type { Program } from './program';

export type EntityId = string;
export type PartParams = Readonly<Record<string, number>>;

/**
 * Instancia de un componente en el mundo. Datos puros y serializables: nunca contiene
 * objetos de Three.js ni de Rapier.
 */
export interface EntityRecord {
  readonly id: EntityId;
  /** Clave en el registro de componentes. */
  readonly type: string;
  readonly name: string;
  /**
   * No hay escala: redimensionar cambia `params` (dimensiones reales), porque una malla
   * escalada dejaría desincronizados el collider, la masa y la inercia.
   */
  readonly transform: Transform;
  readonly params: PartParams;
  readonly materialId: MaterialId;
  /** Sujeta a su sitio: la simulación no la mueve. */
  readonly anchored: boolean;
}

export interface WorldDocument {
  readonly schemaVersion: 8;
  readonly id: string;
  readonly name: string;
  /** Las reglas que no están son las normales: `rulesOf`. */
  readonly simulation: { readonly gravity: Vec3 } & Partial<Omit<SimulationRules, 'gravity'>>;
  readonly entities: Readonly<Record<EntityId, EntityRecord>>;
  readonly connections: Readonly<Record<ConnectionId, ConnectionRecord>>;
  /** Con una de sus piezas aquí, un mecanismo funciona siempre, sin iniciar la simulación. */
  readonly running: readonly EntityId[];
  /** Mandos que el jugador ha movido. Aparte de las piezas, para accionarlos en marcha. */
  readonly controls: Readonly<Record<EntityId, number>>;
  /** Microcontroladores cuyo programa ha cambiado el jugador. */
  readonly programs: Readonly<Record<EntityId, Program>>;
}

export type PartCategory =
  | 'construction'
  | 'mechanics'
  | 'motors'
  | 'electricity'
  | 'electronics'
  | 'automation'
  | 'fluids'
  | 'measure'
  | 'magnetism'
  | 'gases'
  | 'waves'
  | 'separation'
  | 'ground'
  | 'biology'
  | 'quantum'
  | 'ballistics'
  | 'chemistry'
  | 'optics'
  | 'astronomy';

export interface ParamSpec {
  readonly key: string;
  readonly label: string;
  readonly unit: string;
  readonly default: number;
  readonly min: number;
  readonly max: number;
  /** Hasta dónde puede subir el jugador ese máximo; sin él, no se puede. */
  readonly ceiling?: number;
  /** Ejes locales (0 = X, 1 = Y, 2 = Z) cuyo gizmo de escala modifica este parámetro. */
  readonly axes: readonly (0 | 1 | 2)[];
  /** Mide medio objeto: la cuadrícula se aplica al diámetro. */
  readonly isRadius: boolean;
  readonly integer?: boolean;
  /** Nombres de los valores 0, 1, 2…: se elige de una lista. */
  readonly options?: readonly string[];
  /** Distancia que alcanza, no una medida de la pieza. */
  readonly reach?: boolean;
  /** Retoca la opción que se cambia a pie (`swaps`): 0, como viene en ella. Tiene su propio panel. */
  readonly tunes?: true;
}

/** Rueda que transmite su giro a otras, por dientes o por correa. Gira alrededor de Y. */
export type Rotor =
  | ({
      readonly kind: 'gear';
      readonly height: number;
      /** Hasta la punta de los dientes. */
      readonly reach: number;
    } & GearSize)
  | { readonly kind: 'pulley'; readonly radius: number; readonly height: number }
  /** Cónico: engrana con otro cuyo eje forma un ángulo recto. `radius`: donde se tocan los dientes. */
  | {
      readonly kind: 'bevel';
      readonly radius: number;
      readonly height: number;
      readonly module: number;
      /** Lo que encoge el radio por cada metro que sube: 1 a 45°. */
      readonly slope: number;
      /** Centro de la franja dentada, en el eje de la pieza. `radius` y `height` son los de la franja. */
      readonly faceY: number;
    };

/** Lo que un motor aplica a las piezas unidas a su eje. */
export interface Drive {
  /** rad/s */
  readonly speed: number;
  /** N·m */
  readonly torque: number;
}

/** Motor de gasolina: rad/s y N·m como mucho. */
export type CombustionModel = Drive;

/** Medidas de un motor de un cilindro, en m. El cilindro va a lo largo de X. */
export interface StrokeSize {
  /** Del eje del cigüeñal a su codo: el pistón recorre el doble. */
  readonly crank: number;
  /** Largo de la biela. */
  readonly rod: number;
}

export interface VehicleWheel {
  /** Su centro, con el coche parado. */
  readonly at: Vec3;
  readonly radius: number;
  readonly width: number;
  readonly steers: boolean;
  readonly drives: boolean;
}

/** Extremo de un coche que se aplasta en un choque, a lo largo de Z. En m, desde su centro. */
export interface CrumpleZone {
  /** La punta, y donde empieza lo rígido. */
  readonly face: number;
  readonly core: number;
  /** La mitad de lo que ocupa a lo ancho. */
  readonly half: number;
  /** A qué alturas da: la primera es la del parachoques. */
  readonly heights: readonly number[];
}

/** Coche que se conduce. Mira hacia -Z y lo mueven los motores soldados a él. */
export interface VehicleModel {
  readonly wheels: readonly VehicleWheel[];
  /** Los ojos de quien conduce. */
  readonly seat: Vec3;
  /** Plataforma para los motores y sus baterías: el centro de su cara de arriba y sus medidas. */
  readonly deck: { readonly at: Vec3; readonly width: number; readonly depth: number };
  /** Donde se apoyan unas alas. */
  readonly roof: Vec3;
  /** De donde sale la cola: es un avión, y sus mandos solo mueven lo que lleve puesto. */
  readonly tail?: Vec3;
  /** Lo que se abolla. */
  readonly crumple?: readonly CrumpleZone[];
  /** Va por la vía: no se conduce por el suelo. */
  readonly onRails?: true;
}

/** Cohete: empuja hacia su +Y y echa los gases por `nozzle`, en su eje. */
export interface RocketModel {
  /** N */
  readonly thrust: number;
  /** kg de combustible, y m de largo en los que va repartido. */
  readonly propellant: number;
  readonly length: number;
  /** Altura de la boca de la tobera, y su radio. */
  readonly nozzle: number;
  readonly radius: number;
  /** Motor a reacción: toma el aire de fuera. Dónde está su ventilador, y su radio. */
  readonly fan?: { readonly at: number; readonly radius: number };
}

/** Aerogenerador: la cabeza se vuelve alrededor del poste, y las palas giran en su eje Z. En m. */
export interface TurbineModel {
  readonly radius: number;
  /** W que da como mucho. */
  readonly power: number;
  /** Lo alto del poste. */
  readonly hub: Vec3;
  /** Respecto a `hub`. */
  readonly head: readonly PlacedShape[];
  readonly blades: readonly PlacedShape[];
}

/** Ala: va de lado a lado a lo largo de X, con el borde de ataque hacia -Z. En m. */
export interface WingModel {
  readonly span: number;
  /** Del borde de ataque al de salida. */
  readonly chord: number;
  /** Su centro. */
  readonly at: Vec3;
  /** rad que lleva levantado el borde de ataque. */
  readonly tilt: number;
  readonly ailerons?: boolean;
}

/** Cola de avión: un estabilizador tumbado y una deriva de pie. En m, como un ala. */
export interface TailModel {
  readonly flat: Omit<WingModel, 'tilt'>;
  /** `span`: lo que mide de alto. */
  readonly fin: Omit<WingModel, 'tilt'>;
}

/** Hélice con su motor: empuja hacia -Z, o hacia `axis`. */
export interface PropellerModel {
  readonly radius: number;
  /** Centro de la hélice. */
  readonly at: Vec3;
  /** 1 si gira a derechas vista desde atrás; si no, -1. */
  readonly sense: number;
  readonly axis?: Vec3;
  /** W de su motor eléctrico; sin esto, la mueve el `engine` de la pieza. */
  readonly electric?: number;
}

/** Globo. En m, con su centro cuando está lleno en el origen. */
export interface BalloonModel {
  /** Lleno del todo: si se hincha algo más, revienta. */
  readonly radius: number;
  /** Altura de su boca. */
  readonly mouth: number;
  /** De qué está lleno al empezar; null, deshinchado. */
  readonly gas: GasKind | null;
  /** [rojo, verde, azul] de 0 a 1. */
  readonly color: Vec3;
}

export type GasKind = 'helium' | 'hydrogen' | 'air' | 'carbonic';

/** Termómetro. En m y °C, en el sistema de la pieza. */
export type MeterModel = {
  /** Lo que alcanza a medir. */
  readonly range: readonly [low: number, high: number];
  /** Donde mide: la punta, o por donde mira. */
  readonly origin: Vec3;
  /** Pantalla, mirando hacia +Z. */
  readonly screen: {
    readonly position: Vec3;
    readonly width: number;
    readonly height: number;
    /** La misma por detrás, en −Z. */
    readonly both?: true;
  };
} & (
  | {
      /** Mira a lo largo de su +X, sin tocar. */
      readonly kind: 'infrared';
      /** Lo que supone que irradia lo que mira, de 0 a 1. */
      readonly emissivity: number;
      /** m a los que ve un círculo de 1 m de ancho. */
      readonly ratio: number;
    }
  /** `response`: s que tarda en un líquido en recorrer casi dos tercios de lo que le falta. */
  | { readonly kind: 'probe'; readonly response: number }
);

/** Depósito de gasolina, en L. */
export interface FuelModel {
  readonly capacity: number;
  /** Con lo que empieza. */
  readonly fill: number;
  /** Donde se conectan las mangueras. */
  readonly mouths: readonly Terminal[];
  /** Mirilla vertical que enseña el nivel: su centro, hacia dónde mira y sus medidas. */
  readonly gauge: {
    readonly position: Vec3;
    /** Radianes alrededor de Y; a 0, mira hacia +Z. */
    readonly yaw: number;
    readonly width: number;
    readonly height: number;
  };
}

/** Donde se conecta un cable. */
export interface Terminal {
  /** Único dentro de la pieza; se guarda en los cables. */
  readonly id: string;
  readonly name: string;
  readonly position: Vec3;
  /** Radio. */
  readonly size: number;
  /** Hacia dónde sale lo que se conecte, unitario. Si no, hacia arriba. */
  readonly direction?: Vec3;
}

/** Los dos bornes por los que entra y sale una corriente. El primero es el positivo. */
export type Port = readonly [Terminal, Terminal];

/** Comportamiento eléctrico de una pieza. Tensiones en V, resistencias en Ω y potencias en W. */
export type ElectricalModel =
  /** Se quema si disipa bastante más que `power`. */
  | { readonly kind: 'resistor'; readonly resistance: number; readonly power: number }
  /** Cerrado si su mando está a 1. */
  | { readonly kind: 'switch' }
  | {
      readonly kind: 'battery';
      readonly voltage: number;
      readonly resistance: number;
      /** Ah */
      readonly capacity: number;
      /** De 0 a 1, al empezar. */
      readonly charge: number;
    }
  /** Vatios al sol del mediodía y voltios sin nada conectado. La luz le da por su cara +Y. */
  | { readonly kind: 'solar' | 'turbine'; readonly power: number; readonly voltage: number }
  /** Se funde si pasan más de `rating` amperios. */
  | { readonly kind: 'fuse'; readonly rating: number }
  /** Sin `voltage` propia, la da su mando. `trips`: se desconecta si se le pide demasiado. */
  | {
      readonly kind: 'supply';
      readonly voltage: number | null;
      readonly limit: number;
      readonly trips?: boolean;
    }
  /** Dos parejas de bornes: entrada y salida. Su mando es la tensión de salida. */
  | { readonly kind: 'transformer'; readonly input: number; readonly power: number }
  /** Corriente alterna de `voltage` voltios de pico. Su mando es la frecuencia, en Hz. */
  | { readonly kind: 'alternator'; readonly voltage: number; readonly limit: number }
  /** Solo deja pasar la corriente del primer borne al segundo, y pierde `forward` voltios. */
  | {
      readonly kind: 'diode';
      readonly forward: number;
      readonly rating: number;
      /** Ω; si no se dice, los de un diodo corriente. */
      readonly resistance?: number;
    }
  /** Faradios, y la tensión que soporta. */
  | { readonly kind: 'capacitor'; readonly capacitance: number; readonly voltage: number }
  /** Henrios, la resistencia de su hilo y los amperios que soporta. */
  | {
      readonly kind: 'inductor';
      readonly inductance: number;
      readonly resistance: number;
      readonly rating: number;
    }
  /** Dibuja la tensión de cada pareja. Su mando son los segundos que caben en la pantalla. */
  | { readonly kind: 'oscilloscope' }
  /** Parejas: drenador-surtidor y puerta-surtidor. Conduce al subir la tensión de la puerta. */
  | { readonly kind: 'transistor'; readonly rating: number }
  /** Parejas: bobina, contacto abierto en reposo y contacto cerrado en reposo. */
  | { readonly kind: 'relay'; readonly voltage: number; readonly power: number }
  /** Parejas: extremo-cursor y cursor-extremo. Su mando, en %, acerca el cursor al primero. */
  | { readonly kind: 'potentiometer'; readonly resistance: number; readonly power: number }
  /** Contacto que cierra lo que detecta `sensor`. */
  | { readonly kind: 'sensor' }
  /** Parejas: alimentación, entrada-tierra de cada entrada y alimentación-salida de cada salida. */
  | { readonly kind: 'controller' }
  /** Cuadro eléctrico: `rating`, A que deja pasar cada salida. Sus parejas las pone `switchboard.ts`. */
  | { readonly kind: 'switchboard'; readonly rating: number; readonly surplus: boolean }
  /** Gasta los vatios que se le pidan, si le llegan sus `voltage` voltios. */
  | { readonly kind: 'regulator'; readonly voltage: number }
  | {
      readonly kind: 'motor';
      /** Nominal: a ella, gira a `speed` sin carga y da `torque` parado. */
      readonly voltage: number;
      readonly speed: number;
      readonly torque: number;
      /** Sin imanes propios: lo que gira y lo que tira salen del campo que cruza su bobina. */
      readonly winding?: {
        readonly turns: number;
        readonly area: number;
        readonly resistance: number;
      };
    };

/** Comportamiento de una pieza con agua. Presiones en Pa, áreas en m² y caudales en m³/s. */
export type HydraulicModel =
  | {
      readonly kind: 'tank';
      readonly area: number;
      readonly height: number;
      /** Parte que está llena al empezar. */
      readonly fill: number;
      /** Altura de cada boca sobre el fondo. */
      readonly levels: readonly number[];
    }
  | { readonly kind: 'main'; readonly pressure: number; readonly area: number }
  /** Entrada y salida. `pressure` sin caudal y `flow` sin presión. */
  | { readonly kind: 'pump'; readonly pressure: number; readonly flow: number }
  /** Se abre con su mando o, si es eléctrica, con corriente. */
  | { readonly kind: 'valve'; readonly area: number; readonly electric: boolean }
  | { readonly kind: 'check'; readonly area: number }
  | { readonly kind: 'spout'; readonly area: number }
  /** Entrada y salida. Su eje deja pasar `displacement` m³ por radián; `area`, la de las bocas. */
  | { readonly kind: 'turbine'; readonly displacement: number; readonly area: number }
  /**
   * Turbina con su generador. `resistance`: Pa por (m³/s)² de su tobera; `efficiency`, la parte de lo
   * que lleva el agua que da en corriente, hasta `power` W.
   */
  | {
      readonly kind: 'hydro';
      readonly resistance: number;
      readonly efficiency: number;
      readonly power: number;
    }
  /** Bocas: la que lo hace subir y la que lo hace bajar. */
  | { readonly kind: 'cylinder'; readonly area: number; readonly stroke: number };

/** Hueco alrededor de Y que puede ocupar un líquido. */
export interface Interior {
  /** Altura de su fondo, respecto al centro de la pieza. */
  readonly bottom: number;
  /** En uno rectangular, el de un hueco redondo con la misma área. */
  readonly profile: Profile;
  /** m de lado a lado, si no es redondo. */
  readonly rect?: { readonly width: number; readonly depth: number };
}

/** Comportamiento de una pieza del laboratorio de química. */
export type ChemicalModel =
  | {
      readonly kind: 'vessel';
      readonly interior: Interior;
      /** Posiciones en SUBSTANCES y en INDICATORS. */
      readonly substance: number;
      readonly indicator: number;
      /** mol/L */
      readonly concentration: number;
      /** De 0 a 1. */
      readonly fill: number;
      /** Llave por la que cae, y lo que tardaría en vaciarse lleno y con ella abierta. */
      readonly outlet?: {
        readonly position: Vec3;
        readonly radius: number;
        readonly seconds: number;
      };
    }
  /** Da toda su potencia eléctrica a lo que tenga encima de `top`. */
  | { readonly kind: 'heater'; readonly top: Vec3 }
  /** Vaso para fundir metal en un horno: lo que se funde dentro toma su forma. */
  | { readonly kind: 'crucible'; readonly interior: Interior }
  /** Hueco con la forma de una pieza. `shape`: la de lo que hay dentro si llega a esa altura. */
  | {
      readonly kind: 'mould';
      readonly interior: Interior;
      readonly shape: (height: number) => Extract<Shape, { height: number }>;
      readonly piece: { readonly type: string; readonly params: PartParams };
      /** Punto del hueco sobre el que se vierte, si no es su centro. */
      readonly gate?: readonly [x: number, z: number];
    }
  /** Cámara cerrada que se mantiene a `target` °C. Con su mando a 1, la puerta está abierta. */
  | { readonly kind: 'furnace'; readonly target: number; readonly chamber: Bounds }
  /** Llama a lo largo de +X desde `nozzle`, con su mando a 1. Medidas en m. */
  | {
      readonly kind: 'torch';
      readonly nozzle: Vec3;
      readonly power: number;
      readonly celsius: number;
      readonly needsAir: boolean;
      readonly reach: number;
      readonly radius: number;
      /** m de radio de donde se concentra el calor. */
      readonly focus: number;
    }
  /** Se lleva en la mano. `reach`: m que alcanza; `cooling`: W/K con los que enfría. */
  | {
      readonly kind: 'extinguisher';
      readonly agent: 'co2' | 'water';
      readonly reach: number;
      readonly cooling: number;
    };

/** Algo que se ajusta con la pieza en marcha. Si solo tiene dos posiciones, es un interruptor. */
export interface Control {
  readonly label: string;
  readonly unit: string;
  readonly default: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  /** Pulsador: vuelve solo a su sitio al soltarlo. */
  readonly momentary?: boolean;
  /** Cómo se llama cada cosa, si no es encender y apagar. */
  readonly verbs?: readonly [on: string, off: string];
}

/** Lo que detecta una pieza, desde un punto suyo. */
export type Sensor =
  /** Algo que corte un rayo a lo largo de su Y local. */
  | { readonly kind: 'beam'; readonly origin: Vec3; readonly range: number }
  /** Luz de las lámparas; `threshold` en W/m². */
  | { readonly kind: 'light'; readonly origin: Vec3; readonly threshold: number }
  /** Agua del propio depósito, de 0 a 1. */
  | { readonly kind: 'level'; readonly threshold: number }
  /** Lo que hay en el recipiente que tiene debajo. */
  | {
      readonly kind: 'mixture';
      readonly measure: 'ph' | 'temperature';
      readonly origin: Vec3;
      readonly threshold: number;
    };

/** Mesa de órbitas. En m, salvo lo que se dice. */
export interface OrreryModel {
  readonly radius: number;
  /** Altura de su tablero y del plano de las órbitas, desde el centro de la pieza. */
  readonly top: number;
  readonly plane: number;
  /** m de verdad que caben en su radio. */
  readonly span: number;
  /** Días que pasan en un segundo. */
  readonly rate: number;
  /** Los astros se ven del tamaño que tendrían de verdad en la mesa. */
  readonly toScale: boolean;
}

/** Astro: en una mesa de órbitas lo mueve la gravedad de los demás. */
export type CelestialModel = {
  /** De verdad: kg y m. */
  readonly mass: number;
  readonly radius: number;
  /** Velocidad al empezar, en partes de la de una órbita redonda, y rad que se inclina. */
  readonly share: number;
  readonly tilt: number;
  /** m a su planeta, si en la mesa se ha puesto más lejos para que se vea; 0, donde está. */
  readonly away?: number;
} & (
  | { readonly kind: 'star'; readonly kelvin: number }
  | { readonly kind: 'planet' | 'comet'; readonly look: PlanetLook }
);

/** Plantilla de un componente. Añadir una pieza al juego es registrar una de estas. */
export type Mount = 'weld' | 'hinge' | 'slider';

export interface PartDefinition {
  readonly type: string;
  readonly name: string;
  /** Otras palabras por las que encontrarlo en la biblioteca. */
  readonly keywords: string;
  readonly category: PartCategory;
  readonly params: readonly ParamSpec[];
  /** Parámetro de opciones que se cambia a pie, con una tecla. */
  readonly swaps?: string;
  readonly defaultMaterial: MaterialId;
  /** Geometría local a partir de los parámetros. Varias formas = pieza compuesta. */
  readonly shapes: (params: PartParams) => readonly PlacedShape[];
  /** Sus formas solo son con lo que choca: lo que se ve lo dibuja otro. */
  readonly ownLook?: true;
  /** kg, si no es maciza: un globo es casi todo aire. */
  readonly mass?: (params: PartParams, density: number) => number;
  /** Su contorno lo dibuja el jugador, y va también en sus parámetros: ver sketch.ts. */
  readonly sketch?: SketchKind;

  // --- Mecánica: el eje de estas piezas es siempre su Y local ---
  /** Cómo se une al colocarla sobre algo. Sin esto, solo queda apoyada. Se lee con `mountOf`. */
  readonly mount?: Mount | ((params: PartParams) => Mount | undefined);
  /** Eje en el que se centran las piezas que se colocan sobre esta. */
  readonly spindle?: {
    readonly joint: 'weld' | 'hinge' | 'slider';
    /** Altura a la que se apoyan; null si pueden ir en cualquier punto del largo. */
    readonly seat: ((params: PartParams) => number) | null;
  };
  readonly rotor?: (params: PartParams) => Rotor;
  readonly drive?: (params: PartParams) => Drive;
  /** Motor de combustión: su mando es el acelerador, en %. */
  readonly engine?: (params: PartParams) => CombustionModel;
  /** Cohete: su mando es el empuje, en %. En un coche lo enciende quien conduce. */
  readonly rocket?: (params: PartParams) => RocketModel;
  /** Se sostiene en el aire al moverse. */
  readonly wing?: (params: PartParams) => WingModel;
  readonly tail?: (params: PartParams) => TailModel;
  /** Lo que mueve su motor sin salir de la pieza: no lleva eje donde montar nada. */
  readonly propeller?: (params: PartParams) => PropellerModel;
  /**
   * Controladora de vuelo: reparte la fuerza entre los rotores eléctricos que lleve su máquina. Mira
   * hacia -Z. Con su mando a 1, sin ayuda.
   */
  readonly autopilot?: boolean;
  /** Mando a distancia: con él se pilota el dron más cercano. */
  readonly remote?: boolean;
  /** Hecha para volar: en el suelo solo se apoya, porque fija no despegaría. */
  readonly airborne?: boolean;
  /** Paracaídas: se abre con su mando, solo al caer o, en un coche, con su tecla. Radio, en m. */
  readonly parachute?: (params: PartParams) => { readonly radius: number };
  /** Lleva gasolina: un motor o un bidón. */
  readonly fuel?: (params: PartParams) => FuelModel;
  /** Tambor: la cuerda que acaba en él se enrolla al girarlo. Radio y ancho, en m. */
  readonly winch?: (params: PartParams) => { readonly radius: number; readonly width: number };
  /**
   * Carro: corre por la superficie en la que se monta, a lo largo de su X local, hasta donde se
   * acaba. Su mando (-1, 0 o 1) es el sentido de la marcha; `speed` en m/s.
   */
  readonly trolley?: (params: PartParams) => { readonly speed: number };
  /** Servo: lo montado en su eje va al ángulo de su mando y se queda ahí. */
  readonly servo?: (params: PartParams) => { readonly torque: number };
  /** Gancho: con su mando cerrado, se agarra a lo que toca. */
  readonly grips?: boolean;

  // --- Electricidad ---
  readonly electrical?: (params: PartParams) => {
    readonly ports: readonly Port[];
    readonly model: ElectricalModel;
  };
  /** Voltios con los que funciona del todo lo que no es eléctrico, como una bomba. */
  readonly supply?: (params: PartParams) => number;
  /** Ampolla que luce según la potencia que recibe; con `power` vatios, del todo. */
  readonly lamp?: (params: PartParams) => {
    readonly position: Vec3;
    readonly radius: number;
    readonly power: number;
    /** #rrggbb; si no, luz cálida. */
    readonly color?: string;
  };

  /** Pantalla que mira hacia +Z, en el centro de `position`. */
  readonly screen?: (params: PartParams) => {
    readonly position: Vec3;
    readonly width: number;
    readonly height: number;
  };

  // --- Fluidos ---
  readonly hydraulic?: (params: PartParams) => {
    /** Donde se conectan las tuberías. */
    readonly mouths: readonly Terminal[];
    /** Punto que fija su altura: el fondo de un depósito o la punta de un caño. */
    readonly base?: Vec3;
    readonly model: HydraulicModel;
  };

  readonly chemical?: (params: PartParams) => ChemicalModel;
  /** Globo: flota con un gas ligero, y en la boca de un recipiente recoge el que se suelta. */
  readonly balloon?: (params: PartParams) => BalloonModel;

  readonly turbine?: (params: PartParams) => TurbineModel;

  /** Aspas que gira el viento alrededor de su eje Y. */
  readonly blades?: (params: PartParams) => { readonly radius: number };

  /** Lo que se dibuja en marcha en un motor de combustión: por dónde echa humo y su eje. */
  readonly engineLook?: (params: PartParams) => {
    readonly exhaust: Vec3;
    readonly shaft: { readonly radius: number; readonly bottom: number; readonly top: number };
  };

  /** Motor transparente: lo que se le ve dentro. `bore`: radio del cilindro; `head`: dónde acaba. */
  readonly strokes?: (
    params: PartParams,
  ) => StrokeSize & { readonly bore: number; readonly head: number };

  readonly vehicle?: (params: PartParams) => VehicleModel;

  readonly orrery?: (params: PartParams) => OrreryModel;
  readonly celestial?: (params: PartParams) => CelestialModel;

  readonly control?: Control;
  /** Parte que se mueve con el mando, de `from` a `to` radianes alrededor de `axis`. */
  readonly handle?: (params: PartParams) => {
    readonly shapes: readonly PlacedShape[];
    readonly pivot: Vec3;
    readonly axis: Vec3;
    readonly from: number;
    readonly to: number;
    /** Metros que se hunde a lo largo del eje. */
    readonly sink?: number;
  };

  /** Rayos de luz que salen a lo largo de +X mientras su mando está encendido. */
  readonly emitter?: (params: PartParams) => {
    readonly origins: readonly Vec3[];
    /** Del rayo que se dibuja, en m. */
    readonly radius: number;
    /** nm; varias, si es luz de muchos colores a la vez. */
    readonly wavelengths: readonly number[];
    /** W de cada rayo, y rad que se abre hacia cada lado. Sin esto, no calienta. */
    readonly power?: number;
    readonly divergence?: number;
  };

  readonly meter?: (params: PartParams) => MeterModel;

  readonly magnet?: (params: PartParams) => MagnetModel;
  readonly coil?: (params: PartParams) => CoilModel;
  readonly current?: (params: PartParams) => StraightWire;

  /** Mide algo, o lleva dentro un experimento. `panel`: la pantalla en la que lo cuenta. */
  readonly apparatus?: (params: PartParams) => ApparatusModel;
  readonly panel?: (params: PartParams) => PanelModel;
  /** Se pone en marcha por sí solo, aunque no lleve motor. */
  readonly runs?: true;

  /** Lente: m a los que junta los rayos; negativa, si los separa. */
  readonly focal?: (params: PartParams) => number;

  readonly sensor?: (params: PartParams) => Sensor;
  /** Con al menos estos voltios, abre la persiana del laboratorio. */
  readonly opensDoor?: (params: PartParams) => number;
  /** Cómo se cuenta que ha dejado de funcionar y cómo se llama arreglarla. */
  readonly failure?: { readonly notice: string; readonly repair: string };
}
