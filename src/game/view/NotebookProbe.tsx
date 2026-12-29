import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { getSelected } from '@/state/editorStore';
import { columnsFor, readSource } from '@/state/measuring';
import { addRow, MAX_ROWS, pageOf, useNotebook } from '@/state/notebookStore';
import { useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';

const INTERVAL = 0.2;

const say = (notice: string) => useSessionStore.setState({ notice });
const number = (value: number) => value.toLocaleString('es', { maximumSignificantDigits: 5 });

/** Lleva al cuaderno lo que marcan los instrumentos: ahora, al pedirlo o cada cierto tiempo. */
export function NotebookProbe({ runtime }: { runtime: GameRuntime }) {
  const wait = useRef(0);
  const served = useRef(useNotebook.getState().requests);
  /** Momento simulado de la última medida que se ha apuntado sola. */
  const last = useRef<number | null>(null);
  useFrame((_, delta) => {
    const state = useNotebook.getState();
    const page = pageOf(state);
    const { entities } = useWorldStore.getState().world;
    const read = () =>
      page
        ? ([page.x, page.y].map(({ source }) =>
            readSource(runtime, entities, source, state.typed),
          ) as [number | null, number | null])
        : ([null, null] as [null, null]);

    if (state.requests !== served.current) {
      served.current = state.requests;
      const [x, y] = read();
      if (!page) say('Abre antes el cuaderno y elige qué medir.');
      else if (x === null || y === null) {
        say(`No hay medida de «${(x === null ? page.x : page.y).label}».`);
      } else if (!addRow([x, y])) say(`La página está llena: caben ${MAX_ROWS} medidas.`);
      else say(`Apuntado: ${number(x)} ${page.x.unit} · ${number(y)} ${page.y.unit}`);
    }

    if (state.every === null || runtime.phase !== 'running') last.current = null;
    else if (last.current === null || runtime.elapsed - last.current >= state.every - 1e-6) {
      last.current = runtime.elapsed;
      const [x, y] = read();
      if (x !== null && y !== null && !addRow([x, y])) useNotebook.setState({ every: null });
    }

    wait.current += delta;
    if (wait.current < INTERVAL || !state.open) return;
    wait.current = 0;
    const now = read();
    if (now[0] !== state.now[0] || now[1] !== state.now[1]) useNotebook.setState({ now });
    const sources = columnsFor(runtime, Object.values(entities), getSelected());
    const keyOf = (all: typeof sources) => JSON.stringify(all);
    if (keyOf(sources) !== keyOf([...state.sources])) useNotebook.setState({ sources });
  });
  return null;
}
