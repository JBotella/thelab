/** Cómo se quema algo. Lo que no lo tiene, no arde. */
export interface Burning {
  /** °C a los que empieza a arder. */
  readonly ignition: number;
  /** Parte de la luz que absorbe. */
  readonly absorbs: number;
  /** °C que sube por cada vatio en una mancha de 2 mm de radio, y s que tarda en notarlo. */
  readonly resistance: number;
  readonly inertia: number;
  /** m de grosor que se consumen por segundo, más deprisa que en la realidad. */
  readonly rate: number;
}

export type SurfaceTexture = 'concrete' | 'wood' | 'brushed' | 'grass';

/** Un material reúne propiedades físicas y visuales: elegir "acero" cambia el peso y el aspecto. */
export interface MaterialDefinition {
  readonly id: string;
  readonly name: string;
  /** false: reservado al escenario, no se ofrecerá al jugador. */
  readonly buildable: boolean;
  readonly physical: {
    /** kg/m³ */
    readonly density: number;
    readonly friction: number;
    /** Elasticidad: 0 no rebota, 1 conserva toda la energía. */
    readonly restitution: number;
  };
  /**
   * Lo que hace con un rayo de luz: devolverlo como un espejo, o dejarlo pasar desviándolo. El
   * índice es A + B/λ² (ley de Cauchy), con λ en µm: el azul se desvía más que el rojo.
   */
  readonly optical?: 'mirror' | { readonly a: number; readonly b: number };
  readonly burns?: Burning;
  readonly visual: {
    readonly color: string;
    readonly roughness: number;
    readonly metalness: number;
    readonly texture?: SurfaceTexture;
    readonly emissiveIntensity?: number;
    /** Menor que 1: deja ver lo que hay detrás. */
    readonly opacity?: number;
  };
}

const definitions = [
  {
    id: 'steel',
    name: 'Acero',
    buildable: true,
    physical: { density: 7850, friction: 0.5, restitution: 0.3 },
    visual: { color: '#aab2b8', roughness: 0.34, metalness: 0.95, texture: 'brushed' },
  },
  {
    id: 'aluminium',
    name: 'Aluminio',
    buildable: true,
    visual: { color: '#c3cacd', roughness: 0.42, metalness: 0.55 },
    physical: { density: 2700, friction: 0.45, restitution: 0.25 },
  },
  {
    id: 'copper',
    name: 'Cobre',
    buildable: true,
    physical: { density: 8960, friction: 0.45, restitution: 0.2 },
    visual: { color: '#d07a4c', roughness: 0.28, metalness: 1, texture: 'brushed' },
  },
  {
    id: 'wood',
    name: 'Madera',
    buildable: true,
    physical: { density: 650, friction: 0.6, restitution: 0.25 },
    visual: { color: '#c99a66', roughness: 0.72, metalness: 0, texture: 'wood' },
    burns: { ignition: 300, absorbs: 0.7, resistance: 800, inertia: 4, rate: 0.004 },
  },
  {
    id: 'cardboard',
    name: 'Cartón',
    buildable: true,
    physical: { density: 150, friction: 0.5, restitution: 0.1 },
    visual: { color: '#b98d5c', roughness: 0.92, metalness: 0 },
    burns: { ignition: 260, absorbs: 0.7, resistance: 1500, inertia: 1.5, rate: 0.012 },
  },
  {
    id: 'paper',
    name: 'Papel',
    buildable: true,
    physical: { density: 800, friction: 0.45, restitution: 0.05 },
    visual: { color: '#f3f1ea', roughness: 0.95, metalness: 0 },
    burns: { ignition: 233, absorbs: 0.4, resistance: 2500, inertia: 0.5, rate: 0.01 },
  },
  {
    id: 'latex',
    name: 'Látex',
    buildable: true,
    physical: { density: 950, friction: 0.9, restitution: 0.5 },
    visual: { color: '#d8443c', roughness: 0.35, metalness: 0 },
  },
  {
    id: 'plastic',
    name: 'Plástico',
    buildable: true,
    physical: { density: 1050, friction: 0.4, restitution: 0.45 },
    visual: { color: '#ff7a1a', roughness: 0.38, metalness: 0 },
  },
  {
    // Tan ligera que el aire la frena: cae despacio en la Tierra y deprisa en la Luna.
    id: 'foam',
    name: 'Espuma',
    buildable: true,
    physical: { density: 30, friction: 0.7, restitution: 0.15 },
    burns: { ignition: 240, absorbs: 0.3, resistance: 3000, inertia: 0.4, rate: 0.03 },
    visual: { color: '#f1ecd8', roughness: 0.95, metalness: 0 },
  },
  {
    // Sintético, hecho con aceite mineral: no se estropea como el de gelatina, pero se funde y arde.
    id: 'ballistic-gel',
    name: 'Gel balístico',
    buildable: false,
    physical: { density: 1030, friction: 0.8, restitution: 0.12 },
    visual: { color: '#e9b777', roughness: 0.22, metalness: 0 },
  },
  {
    id: 'acrylic',
    name: 'Metacrilato',
    buildable: true,
    physical: { density: 1190, friction: 0.4, restitution: 0.3 },
    optical: { a: 1.4787, b: 0.0035 },
    visual: { color: '#d5edf2', roughness: 0.12, metalness: 0, opacity: 0.42 },
  },
  {
    id: 'glass',
    name: 'Vidrio',
    buildable: true,
    physical: { density: 2500, friction: 0.4, restitution: 0.2 },
    optical: { a: 1.5046, b: 0.0042 },
    visual: { color: '#a9d3dc', roughness: 0.05, metalness: 0, opacity: 0.45 },
  },
  {
    // Con mucho plomo: separa los colores cuatro veces más que el de las ventanas.
    id: 'flint-glass',
    name: 'Vidrio óptico',
    buildable: true,
    physical: { density: 4280, friction: 0.4, restitution: 0.2 },
    optical: { a: 1.728, b: 0.01342 },
    visual: { color: '#c9dfe6', roughness: 0.03, metalness: 0, opacity: 0.4 },
  },
  {
    id: 'mirror',
    name: 'Espejo',
    buildable: true,
    physical: { density: 2500, friction: 0.4, restitution: 0.2 },
    optical: 'mirror',
    visual: { color: '#eef3f5', roughness: 0.02, metalness: 1 },
  },
  {
    id: 'circuit-board',
    name: 'Placa de circuito',
    buildable: true,
    physical: { density: 1850, friction: 0.4, restitution: 0.2 },
    visual: { color: '#17694a', roughness: 0.45, metalness: 0.05 },
  },
  {
    id: 'silicon',
    name: 'Silicio',
    buildable: true,
    physical: { density: 2330, friction: 0.4, restitution: 0.2 },
    visual: { color: '#1c2f57', roughness: 0.22, metalness: 0.35 },
  },
  {
    id: 'plastic-white',
    name: 'Plástico blanco',
    buildable: true,
    physical: { density: 1050, friction: 0.4, restitution: 0.45 },
    visual: { color: '#e9ecea', roughness: 0.42, metalness: 0 },
  },
  {
    id: 'rubber',
    name: 'Caucho',
    buildable: true,
    physical: { density: 1200, friction: 1, restitution: 0.8 },
    visual: { color: '#2a2d30', roughness: 0.9, metalness: 0 },
  },
  {
    id: 'concrete',
    name: 'Hormigón',
    buildable: true,
    physical: { density: 2400, friction: 0.8, restitution: 0.1 },
    visual: { color: '#a9aba8', roughness: 0.85, metalness: 0, texture: 'concrete' },
  },
  {
    id: 'ceramic',
    name: 'Cerámica refractaria',
    buildable: true,
    physical: { density: 2200, friction: 0.6, restitution: 0.1 },
    visual: { color: '#d8c8ae', roughness: 0.9, metalness: 0 },
  },
  {
    id: 'ice',
    name: 'Hielo',
    buildable: true,
    physical: { density: 917, friction: 0.05, restitution: 0.1 },
    // Opaco: transparente, el agua taparía la parte sumergida.
    visual: { color: '#c4e6f5', roughness: 0.12, metalness: 0 },
  },
  {
    id: 'tin',
    name: 'Estaño',
    buildable: true,
    physical: { density: 7290, friction: 0.4, restitution: 0.1 },
    visual: { color: '#d9dbd6', roughness: 0.3, metalness: 0.8 },
  },
  {
    id: 'lead',
    name: 'Plomo',
    buildable: true,
    physical: { density: 11340, friction: 0.5, restitution: 0.05 },
    visual: { color: '#747b85', roughness: 0.55, metalness: 0.7 },
  },
  {
    id: 'gold',
    name: 'Oro',
    buildable: true,
    physical: { density: 19300, friction: 0.45, restitution: 0.1 },
    visual: { color: '#e8b53c', roughness: 0.25, metalness: 0.9 },
  },
  {
    id: 'zinc',
    name: 'Zinc',
    buildable: true,
    physical: { density: 7140, friction: 0.45, restitution: 0.15 },
    visual: { color: '#aeb7c0', roughness: 0.45, metalness: 0.7 },
  },
  {
    id: 'bronze',
    name: 'Bronce',
    buildable: true,
    physical: { density: 8780, friction: 0.35, restitution: 0.3 },
    visual: { color: '#a8703a', roughness: 0.35, metalness: 0.85 },
  },
  {
    id: 'brass',
    name: 'Latón',
    buildable: true,
    physical: { density: 8500, friction: 0.35, restitution: 0.3 },
    visual: { color: '#cfab52', roughness: 0.3, metalness: 0.85 },
  },
  {
    id: 'solder',
    name: 'Soldadura de estaño',
    buildable: true,
    physical: { density: 8600, friction: 0.45, restitution: 0.05 },
    visual: { color: '#b9bec2', roughness: 0.35, metalness: 0.75 },
  },
  {
    id: 'rose-gold',
    name: 'Oro rosa',
    buildable: true,
    physical: { density: 15000, friction: 0.4, restitution: 0.15 },
    visual: { color: '#dd9a78', roughness: 0.25, metalness: 0.9 },
  },
  // --- Escenario ---
  {
    id: 'lab-floor',
    name: 'Suelo del laboratorio',
    buildable: false,
    physical: { density: 2400, friction: 0.8, restitution: 0.1 },
    visual: { color: '#8b9090', roughness: 0.62, metalness: 0, texture: 'concrete' },
  },
  {
    id: 'lab-wall',
    name: 'Pared',
    buildable: false,
    physical: { density: 2400, friction: 0.7, restitution: 0.1 },
    visual: { color: '#c3c8c6', roughness: 0.9, metalness: 0, texture: 'concrete' },
  },
  {
    id: 'lab-petrol',
    name: 'Panel petróleo',
    buildable: false,
    physical: { density: 7850, friction: 0.5, restitution: 0.2 },
    visual: { color: '#2a6b76', roughness: 0.5, metalness: 0.25 },
  },
  {
    id: 'lab-graphite',
    name: 'Estructura grafito',
    buildable: false,
    physical: { density: 7850, friction: 0.5, restitution: 0.2 },
    visual: { color: '#465057', roughness: 0.55, metalness: 0.3 },
  },
  {
    id: 'lab-safety',
    name: 'Naranja de seguridad',
    buildable: false,
    physical: { density: 7850, friction: 0.5, restitution: 0.2 },
    visual: { color: '#ff7a1a', roughness: 0.48, metalness: 0.1 },
  },
  {
    id: 'lab-red',
    name: 'Rojo de extintor',
    buildable: false,
    physical: { density: 7850, friction: 0.5, restitution: 0.2 },
    visual: { color: '#c8201c', roughness: 0.48, metalness: 0.1 },
  },
  {
    id: 'lab-line',
    name: 'Pintura de suelo',
    buildable: false,
    physical: { density: 1200, friction: 0.8, restitution: 0.1 },
    visual: { color: '#b9c0bf', roughness: 0.7, metalness: 0 },
  },
  {
    id: 'lab-lamp',
    name: 'Luminaria',
    buildable: false,
    physical: { density: 1000, friction: 0.5, restitution: 0.1 },
    visual: { color: '#fff1dc', roughness: 1, metalness: 0, emissiveIntensity: 3.2 },
  },
  {
    id: 'lab-emergency',
    name: 'Luz de emergencia',
    buildable: false,
    physical: { density: 1000, friction: 0.5, restitution: 0.1 },
    visual: { color: '#5fe08f', roughness: 1, metalness: 0, emissiveIntensity: 1.6 },
  },
  {
    id: 'lab-white',
    name: 'Laminado blanco',
    buildable: false,
    physical: { density: 1400, friction: 0.4, restitution: 0.2 },
    visual: { color: '#dfe4e3', roughness: 0.35, metalness: 0 },
  },
  {
    id: 'lab-screen',
    name: 'Pantalla',
    buildable: false,
    physical: { density: 1000, friction: 0.5, restitution: 0.1 },
    visual: { color: '#6fe3a8', roughness: 1, metalness: 0, emissiveIntensity: 1.2 },
  },
  {
    id: 'lab-asphalt',
    name: 'Asfalto',
    buildable: false,
    physical: { density: 2400, friction: 0.9, restitution: 0.1 },
    visual: { color: '#63696c', roughness: 0.95, metalness: 0, texture: 'concrete' },
  },
  {
    id: 'lab-grass',
    name: 'Hierba',
    buildable: false,
    physical: { density: 1500, friction: 0.7, restitution: 0.05 },
    visual: { color: '#7c9657', roughness: 1, metalness: 0, texture: 'grass' },
  },
  {
    id: 'lab-foliage',
    name: 'Follaje',
    buildable: false,
    physical: { density: 600, friction: 0.7, restitution: 0.1 },
    visual: { color: '#4d7049', roughness: 1, metalness: 0 },
  },
  {
    id: 'lab-bark',
    name: 'Corteza',
    buildable: false,
    physical: { density: 600, friction: 0.7, restitution: 0.1 },
    visual: { color: '#6a5543', roughness: 1, metalness: 0 },
  },
] as const satisfies readonly MaterialDefinition[];

export type MaterialId = (typeof definitions)[number]['id'];

const byId: ReadonlyMap<string, MaterialDefinition> = new Map(definitions.map((d) => [d.id, d]));

export const buildableMaterials = definitions.filter((definition) => definition.buildable);

export function getMaterial(id: string): MaterialDefinition {
  const material = byId.get(id);
  if (!material) throw new Error(`Material desconocido: "${id}"`);
  return material;
}
