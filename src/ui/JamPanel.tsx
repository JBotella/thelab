import { showPieces } from '@/state/editorActions';
import { isExploring, useSessionStore } from '@/state/sessionStore';
import { useSimulationStore } from '@/state/simulationStore';
import { useWorldStore } from '@/state/worldStore';
import { jammedPieces, type Clash, type Jam } from '@/systems/mechanics/jams';

/** Si todo se atasca a la vez, con los primeros basta para empezar a arreglar. */
const SHOWN = 3;

function describeClash({ belts, geared, opposite }: Clash): { what: string; how: string } {
  const [they, each] =
    belts.length === 0
      ? ['Estos engranajes', 'cada uno']
      : geared
        ? ['Estos engranajes y correas', 'cada uno']
        : ['Estas correas', 'cada una'];
  return opposite
    ? {
        what: `${they} se contradicen: forman un círculo en el que una misma rueda tendría que girar en los dos sentidos a la vez.`,
        how: 'Quita una pieza para abrir el círculo.',
      }
    : {
        what: `${they} se contradicen: ${each} pide una velocidad distinta al mismo eje.`,
        how:
          belts.length > 0
            ? 'Quita una correa, o iguala los tamaños.'
            : 'Quita un engranaje, o iguala los tamaños.',
      };
}

function JamItem({ jam }: { jam: Jam }) {
  const entities = useWorldStore((state) => state.world.entities);
  const exploring = useSessionStore(isExploring);
  const stopped = useSimulationStore((state) => state.phase === 'stopped');
  const ids = jammedPieces(jam);
  const [a, b] = ids.map((id) => entities[id]?.name);
  const { what, how } =
    jam.kind === 'clash'
      ? describeClash(jam)
      : {
          what:
            b === undefined
              ? `«${a}» roza con el suelo, una pared o una mesa.`
              : a === b
                ? `Dos piezas «${a}» se rozan y se frenan.`
                : `«${a}» y «${b}» se rozan y se frenan.`,
          how: 'Sepáralas o haz más pequeña alguna.',
        };
  return (
    <li>
      <p>{what}</p>
      <p className="jam__how">
        {how} {!stopped && 'Antes, detén la simulación.'}
      </p>
      {!exploring && (
        <button type="button" className="tool" onClick={() => showPieces(ids)}>
          Ver las piezas
        </button>
      )}
    </li>
  );
}

/** Explica por qué no se mueve un mecanismo. Las piezas se marcan en la escena (JamView). */
export function JamPanel() {
  const jams = useSimulationStore((state) => state.jams);
  if (jams.length === 0) return null;
  return (
    <section className="panel jam" role="status">
      <h2>Mecanismo atascado</h2>
      <ul>
        {jams.slice(0, SHOWN).map((jam) => (
          <JamItem key={[...jammedPieces(jam), jam.kind].join()} jam={jam} />
        ))}
      </ul>
    </section>
  );
}
