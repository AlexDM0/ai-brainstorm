import type { Board } from '../../shared/board.ts';
import type { Entity, EntityKey } from '../transaction/@types/EntityTypes.ts';
import { EntityUtil } from '../transaction/utils/EntityUtil.ts';
import type { ImagesByEntity, UndoPart } from './@types/UndoTypes.ts';
import { EntityFieldUtil } from './utils/EntityFieldUtil.ts';

/** Fields that state one fact together: when one of them changed since, the others stay with it. */
const FIELDS_THAT_BELONG_TOGETHER = [['label', 'previousLabel'], ['state', 'answer', 'outcome', 'waitingOn']];

/** Claude ranks the whole possibilities row at once, which says nothing about one idea in it. */
const FIELDS_OF_THE_ROW = ['rank'];

/** An open part can be undone; a finished one is as it was before the action already; a changed one got a later value. */
export type PartProgress = 'open' | 'finished' | 'changedSince';

export function undoPartsOf(images: ImagesByEntity): UndoPart[] {
  return [...images].flatMap(([key, { before, after }]): UndoPart[] => {
    const [kind, id] = EntityUtil.kindAndIdOf(key);

    if (before && after) return fieldGroupsOf(EntityFieldUtil.changedFields(before, after)).map((fields) => ({ kind, id, change: 'restoreFields', fields, before, after }));

    if (before) return [{ kind, id, change: 'putBack', fields: [], before, after }];

    return after ? [{ kind, id, change: 'takeOff', fields: [], before, after }] : [];
  });
}

/** `removedSince` holds what Claude removed after the action: when it is there now, it is another one. */
export function progressOf(part: UndoPart, board: Board, removedSince: ReadonlySet<EntityKey>): PartProgress {
  const { kind, id, change, fields, before, after } = part;
  const current = EntityUtil.listOf(board, kind).find((entity) => entity.id === id);
  const wasRemovedSince = removedSince.has(EntityUtil.keyOf(kind, id));

  if (change === 'putBack') return current || wasRemovedSince ? 'changedSince' : 'open';

  if (change === 'takeOff') {
    if (!current) return 'finished';

    return !wasRemovedSince && after && isUntouched(current, after) ? 'open' : 'changedSince';
  }

  if (!current || wasRemovedSince || !before || !after) return 'changedSince';

  if (fields.every((field) => EntityFieldUtil.isSameValue(current, before, field))) return 'finished';

  return fields.every((field) => EntityFieldUtil.isSameValue(current, after, field) || EntityFieldUtil.isSameValue(current, before, field)) ? 'open' : 'changedSince';
}

function isUntouched(current: Entity, after: Entity): boolean {
  return EntityFieldUtil.changedFields(current, after).every((field) => FIELDS_OF_THE_ROW.includes(field));
}

function fieldGroupsOf(fields: string[]): string[][] {
  const together = FIELDS_THAT_BELONG_TOGETHER.map((group) => fields.filter((field) => group.includes(field)));
  const alone = fields.flatMap((field) => (FIELDS_THAT_BELONG_TOGETHER.flat().includes(field) ? [] : [[field]]));

  return [...together.filter((group) => group.length > 0), ...alone];
}
