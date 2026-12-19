/** Ficha de un componente: lo que alguien que no lo conoce necesita para usarlo y aprender con él. */
export interface Guide {
  /** Qué es y para qué sirve, también fuera del juego. */
  readonly what: string;
  /** Cómo se usa, paso a paso. */
  readonly steps: readonly string[];
  /** La idea científica que hay detrás, con su fórmula si la tiene. */
  readonly idea: string;
  /** Algo que probar, y lo que se verá. Tiene que ocurrir de verdad en la simulación. */
  readonly experiment: string;
}

/** Por tipo de componente. */
export type Guides = Readonly<Record<string, Guide>>;
