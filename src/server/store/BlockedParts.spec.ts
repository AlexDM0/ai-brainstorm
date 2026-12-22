import { expect, test } from 'bun:test';
import { type Board, type Decision, type DecisionState, type Idea, type Link, emptyBoard } from '../../shared/board.ts';
import type { UndoPart } from './@types/UndoTypes.ts';
import { blockedParts } from './BlockedParts.ts';

/** The rules that need a whole story are in RestoreEntities.spec.ts; here is which part a rule holds back, and that it holds back no more. */

const idea = (id: string, fields: Partial<Idea> = {}): Idea => ({
  id, label: id, author: 'owner', place: 'board', pinned: false, clusterId: null, proposedCutReason: null, cutObjection: null, previousLabel: null, revision: 1, ...fields,
});

const link = (from: string, to: string): Link => ({ id: `${from}--${to}`, kind: 'buildsOn', from, to, revision: 1 });
const putBack = (kind: 'idea' | 'link', before: Idea | Link): UndoPart => ({ kind, id: before.id, change: 'putBack', fields: [], before, after: null });
const board = (fields: Partial<Board>): Board => ({ ...emptyBoard('Example topic'), ...fields });

const contentOfPoint = { sourceIdeaIds: [], whyItMatters: '', buildsOn: '', dependsOn: [], facts: [], options: [], position: '', positionOptionKey: null, flip: '' };

const point = (id: string, fields: Partial<Decision> = {}): Decision => ({
  ...contentOfPoint, id, title: id, kind: 'raised', state: 'open', waitingOn: null, answer: null, claudeReply: null, outcome: null, assumptions: [], revision: 1, ...fields,
});

const pointPart = (id: string, fields: string[], before: Partial<Decision>, after: Partial<Decision>): UndoPart => ({ kind: 'decision', id, change: 'restoreFields', fields, before: point(id, before), after: point(id, after) });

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

test('holds back a parked or dropped state on a point that is marked for a check', () => {
  const partFor = (state: DecisionState) => pointPart('D2', ['state'], { state }, { state: 'open' });

  const heldBack = (state: DecisionState, awaitingRecheck: string | null) =>
    blockedParts({ board: board({ decisions: [point('D2', { state, awaitingRecheck })] }), open: [partFor(state)], staying: [] });

  for (const state of ['parked', 'dropped'] as const) {
    expect(heldBack(state, 'D1')).toEqual([{ part: partFor(state), reason: 'changedSince' }]);
    expect(heldBack(state, null)).toEqual([]);
  }

  expect(heldBack('answered', 'D1')).toEqual([]);
});

test('leaves the marks of an answer that stays, also when the answer changed no state', () => {
  const answer = pointPart('D1', ['answer'], { answer: { optionKey: null, text: 'A file' } }, { answer: { optionKey: null, text: 'A database' } });
  const mark = pointPart('D2', ['awaitingRecheck'], {}, { awaitingRecheck: 'D1' });
  const otherMark = pointPart('D3', ['awaitingRecheck'], {}, { awaitingRecheck: 'D4' });

  expect(blockedParts({ board: board({ decisions: [point('D1'), point('D2'), point('D3')] }), open: [mark, otherMark], staying: [{ part: answer, reason: 'changedSince' }] })).toEqual([{ part: mark, reason: null }]);
});
