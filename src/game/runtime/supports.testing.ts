import { connectionFrame, type ConnectionRecord } from '@/entities/connections';
import { createEntity } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';

/** Uniones que sujetan una pieza al escenario por un punto, que tiene que tocar algo fijo. */
const PINNED = ['hinge', 'slider', 'ball', 'spring'];

/**
 * Las pruebas sujetan piezas «al mundo» en el aire para no construir soportes. El juego no lo
 * permite: aquí cada una se apoya en un taco anclado de 1 cm justo en su punto de giro. La unión
 * pasa a ser con el taco, y las piezas unidas no chocan entre sí.
 */
export function onSupports(world: WorldDocument): WorldDocument {
  const added: EntityRecord[] = [];
  const connections = Object.fromEntries(
    Object.values(world.connections).map((link): [string, ConnectionRecord] => {
      if (link.b !== null || !PINNED.includes(link.kind)) return [link.id, link];
      const piece = world.entities[link.a]!;
      const point = link.kind === 'spring' ? link.anchorB : connectionFrame(link, piece).anchor;
      const support = createEntity('primitive.box', {
        name: 'Soporte',
        anchored: true,
        params: { width: 0.01, height: 0.01, depth: 0.01 },
        transform: { position: point },
      });
      added.push(support);
      return [link.id, { ...link, b: support.id, anchorB: [0, 0, 0] }];
    }),
  );
  const entities = { ...world.entities, ...Object.fromEntries(added.map((e) => [e.id, e])) };
  return { ...world, entities, connections };
}
