import { expect, test } from 'bun:test';
import { type Board, type Idea, type Link, emptyBoard } from '../../shared/board.ts';
import type { UndoPart } from './@types/UndoTypes.ts';
import { blockedParts } from './BlockedParts.ts';

/** The rules that need a whole story are in RestoreEntities.spec.ts; here is which part a rule holds back, and that it holds back no more. */

const idea = (id: string, fields: Partial<Idea> = {}): Idea => ({
  id, label: id, author: 'owner', place: 'board', pinned: false, clusterId: null, proposedCutReason: null, cutObjection: null, previousLabel: null, revision: 1, ...fields,
});

const link = (from: string, to: string): Link => ({ id: `${from}--${to}`, kind: 'buildsOn', from, to, revision: 1 });
const putBack = (kind: 'idea' | 'link', before: Idea | Link): UndoPart => ({ kind, id: before.id, change: 'putBack', fields: [], before, after: null });
const board = (fields: Partial<Board>): Board => ({ ...emptyBoard('Example topic'), ...fields });

test('holds nothing back on a consistent board', () => {
  const [cost, scope] = [idea('cost'), idea('scope')];

  expect(blockedParts({ board: board({ ideas: [cost, scope], links: [link('cost', 'scope')] }), open: [putBack('idea', cost), putBack('link', link('cost', 'scope'))], staying: [] })).toEqual([]);
});

test('holds back only the link that misses an idea', () => {
  const [cost, scope] = [idea('cost'), idea('scope')];
  const broken = putBack('link', link('cost', 'gone'));

  expect(blockedParts({ board: board({ ideas: [cost, scope], links: [link('cost', 'gone'), link('cost', 'scope')] }), open: [broken, putBack('link', link('cost', 'scope'))], staying: [] }))
    .toEqual([{ part: broken, reason: 'changedSince' }]);
});

test('holds back as many ideas as the possibilities row has too many', () => {
  const row = Array.from({ length: 12 }, (_, index) => idea(`idea-${index}`, { place: 'arrived' }));
  const open = row.slice(0, 3).map((entry) => putBack('idea', entry));

  expect(blockedParts({ board: board({ ideas: row }), open, staying: [] })).toEqual(open.slice(1).map((part) => ({ part, reason: 'rowIsFull' })));
});

test('leaves the links of a merge when an idea stays away, without telling of each', () => {
  const part = putBack('link', link('cost', 'scope'));

  expect(blockedParts({ board: board({}), open: [part], staying: [{ part: putBack('idea', idea('cost')), reason: 'nameIsTaken' }] })).toEqual([{ part, reason: null }]);
});
