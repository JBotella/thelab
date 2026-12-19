import { showPieces } from '@/state/editorActions';
import { isExploring, useSessionStore } from '@/state/sessionStore';
import { useSimulationStore } from '@/state/simulationStore';
import { useWorldStore } from '@/state/worldStore';
import { jammedPieces, type Clash, type Jam, type Rub } from '@/systems/mechanics/jams';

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

const describeRub = ({ b }: Rub, [first, second]: readonly (string | undefined)[]) => ({
  what:
    b === null
      ? `«${first}» roza con el suelo, una pared o una mesa.`
      : first === second
        ? `Dos piezas «${first}» se rozan y se frenan.`
        : `«${first}» y «${second}» se rozan y se frenan.`,
  how: 'Sepáralas o haz más pequeña alguna.',
});

/** Con dos cifras basta: es para comparar, no para medir. */
const newtons = (force: number) => Number(force.toPrecision(2)).toLocaleString('es-ES');

function describe(jam: Jam, names: readonly (string | undefined)[]) {
  switch (jam.kind) {
    case 'clash':
      return describeClash(jam);
    case 'rub':
      return describeRub(jam, names);
    case 'overload':
      return {
        what: `«${names[0]}» no puede mover «${names[1]}»: empuja con ${newtons(jam.force)} N, y hace falta más.`,
        how: 'Dale más radio al cilindro o más presión al agua, o aligera la carga.',
      };
  }
}

function JamItem({ jam }: { jam: Jam }) {
  const entities = useWorldStore((state) => state.world.entities);
  const exploring = useSessionStore(isExploring);
  const stopped = useSimulationStore((state) => state.phase === 'stopped');
  const ids = jammedPieces(jam);
  const names = ids.map((id) => entities[id]?.name);
  const { what, how } = describe(jam, names);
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
