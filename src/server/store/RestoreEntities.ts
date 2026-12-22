import type { Board } from '../../shared/board.ts';
import type { Entity, EntityKey, EntityKind } from '../transaction/@types/EntityTypes.ts';
import type { BoardTransaction } from '../transaction/BoardTransaction.ts';
import { EntityUtil } from '../transaction/utils/EntityUtil.ts';
import type { ImagesByEntity, Stay, StayingPart, UndoPart } from './@types/UndoTypes.ts';
import { applyUndoParts } from './ApplyUndoParts.ts';
import { blockedParts, joinsSamePair } from './BlockedParts.ts';
import { progressOf, undoPartsOf } from './UndoParts.ts';

export interface EntitiesToRestore {
  images:       ImagesByEntity;
  /** What Claude removed since the action. */
  removedSince: ReadonlySet<EntityKey>;
  /** The kinds that are left as they are now. */
  leftKinds:    EntityKind[];
}

/** Takes an action back where nothing changed since and the board stays consistent; tells what of it stays. */
export function restoreEntities(transaction: BoardTransaction, { images, removedSince, leftKinds }: EntitiesToRestore): Stay[] {
  const { board } = transaction;
  const parts = undoPartsOf(images).filter(({ kind }) => !leftKinds.includes(kind));
  const unlinkedSince = [...images].flatMap(([key, { after }]) => (after && 'from' in after && removedSince.has(key) ? [after] : []));
  const isUnlinkedSince = ({ change, before }: UndoPart) => change === 'putBack' && before !== null && 'from' in before && unlinkedSince.some((link) => joinsSamePair(link, before));
  const progress = new Map(parts.map((part) => [part, isUnlinkedSince(part) ? 'changedSince' : progressOf(part, board, removedSince)]));
  const staying: StayingPart[] = parts.filter((part) => progress.get(part) === 'changedSince').map((part) => ({ part, reason: 'changedSince' }));
  let open = parts.filter((part) => progress.get(part) === 'open');

  for (;;) {
    const blocked = blockedParts({ board: boardAfter(board, open), open, staying });

    if (blocked.length === 0) break;
    staying.push(...blocked);
    open = open.filter((part) => !blocked.some((entry) => entry.part === part));
  }

  for (const { kind, id } of open) transaction.touch(kind, id);
  applyUndoParts(board, open);
  const withoutCluster = open.filter((part) => lostItsCluster(board, part)).map((part): StayingPart => ({ part, reason: 'changedSince' }));
  const stays = [...staying, ...withoutCluster].flatMap((entry) => stayOf(entry, board));

  return stays.filter((stay, index) => stays.findIndex((other) => other.name === stay.name && other.reason === stay.reason) === index);
}

function boardAfter(board: Board, parts: UndoPart[]): Board {
  const copy = { ...board, ideas: structuredClone(board.ideas), links: structuredClone(board.links), clusters: structuredClone(board.clusters), decisions: structuredClone(board.decisions) };
  applyUndoParts(copy, parts);

  return copy;
}

function lostItsCluster(restored: Board,{ kind, id, change, before }: UndoPart): boolean {
  if (kind !== 'idea' || change !== 'putBack' || !before || !('clusterId' in before)) return false;

  return before.clusterId !== null && restored.ideas.find((idea) => idea.id === id)?.clusterId === null;
}

function stayOf({ part, reason }: StayingPart, board: Board): Stay[] {
  const { kind, id, change, before, after } = part;
  const current = EntityUtil.listOf(board, kind).find((entity) => entity.id === id);
  // A name that is taken is the one from before the action.
  const entity = change === 'restoreFields' && reason !== 'nameIsTaken' ? current ?? after : before ?? after;

  return entity && reason ? [{ kind, name: nameOf(entity, board), reason }] : [];
}

function nameOf(entity: Entity, board: Board): string {
  if ('label' in entity) return entity.label;

  if ('from' in entity) return [entity.from, entity.to].map((id) => board.ideas.find((idea) => idea.id === id)?.label ?? id).join(' – ');

  return entity.id;
}
