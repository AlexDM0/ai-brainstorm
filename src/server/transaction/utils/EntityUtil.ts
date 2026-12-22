import type { Board } from '../../../shared/board.ts';
import type { Entity, EntityKey, EntityKind } from '../@types/EntityTypes.ts';

function listOf(board: Board, kind: EntityKind): Entity[] {
  switch (kind) {
    case 'idea': return board.ideas;

    case 'link': return board.links;

    case 'cluster': return board.clusters;

    case 'decision': return board.decisions;

    case 'sketch': return board.sketches;
  }
}

function keyOf(kind: EntityKind, id: string): EntityKey {
  return `${kind}:${id}`;
}

function kindAndIdOf(key: EntityKey): [EntityKind, string] {
  const separatorIndex = key.indexOf(':');

  // SAFETY: every key is built as `${kind}:${id}` from an EntityKind, so the part before the first colon is one.
  return [key.slice(0, separatorIndex) as EntityKind, key.slice(separatorIndex + 1)];
}

/** Finds entities on the board, and names them by a key that holds their kind and id. */
export const EntityUtil = { listOf, keyOf, kindAndIdOf } as const;
