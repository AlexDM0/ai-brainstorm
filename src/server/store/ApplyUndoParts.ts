import type { Board } from '../../shared/board.ts';
import { EntityUtil } from '../transaction/utils/EntityUtil.ts';
import type { UndoPart } from './@types/UndoTypes.ts';
import { EntityFieldUtil } from './utils/EntityFieldUtil.ts';

/** Undoes the parts on this board, whatever that makes of it; an idea comes back outside a cluster that is gone. */
export function applyUndoParts(board: Board, parts: UndoPart[]): void {
  for (const part of parts) applyUndoPart(board, part);

  for (const { kind, id, change } of parts) {
    const idea = kind === 'idea' && change === 'putBack' ? board.ideas.find((candidate) => candidate.id === id) : undefined;

    if (idea && !board.clusters.some((cluster) => cluster.id === idea.clusterId)) idea.clusterId = null;
  }
}

function applyUndoPart(board: Board, { kind, id, change, fields, before }: UndoPart): void {
  const list = EntityUtil.listOf(board, kind);
  const index = list.findIndex((entity) => entity.id === id);
  const current = list[index];

  if (change === 'takeOff') {
    if (current) list.splice(index, 1);
  } else if (before && change === 'putBack') {
    list.push(structuredClone(before));
  } else if (before && current) {
    for (const field of fields) EntityFieldUtil.copyField(before, current, field);
  }
}
