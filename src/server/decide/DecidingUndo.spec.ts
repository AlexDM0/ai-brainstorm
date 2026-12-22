import { describe, expect, test } from 'bun:test';
import { type Board, type Decision, type DecisionState, emptyBoard } from '../../shared/board.ts';
import { decidingUndoStepFor, decidingWentOnSince, undoDecidingStep } from './DecidingUndo.ts';

/** An undo puts back where the session was, but never over something that changed after the action. */

const decision = (id: string, state: DecisionState): Decision => ({
  id, title:             id, kind:              'raised', state, sourceIdeaIds:     [], whyItMatters:      '', buildsOn:          '', dependsOn:         [], facts:             [], options:           [], position:          '',
  positionOptionKey: null, flip:              '', waitingOn:         null, answer:            null, claudeReply:       null, outcome:           null, assumptions:       [], revision:          1,
});

const board = (fields: Partial<Board>): Board => ({ ...emptyBoard('Example topic'), ...fields });

const unstarted = board({ decisions: [decision('D1', 'proposed')] });
const started = board({ decisions: [decision('D1', 'open')], decisionsStarted: true, focusDecisionId: 'D1', phase: 'decide' });

function stepOf(before: Board, after: Board, touchedIds = ['D1']) {
  const step = decidingUndoStepFor(before, after, touchedIds);

  if (!step) throw new Error('There is nothing to undo');

  return step;
}

function undoneOn(now: Board): Board {
  const undone = structuredClone(now);
  undoDecidingStep(undone, stepOf(unstarted, started));

  return undone;
}

test('an action that touches no decision and starts nothing has no step', () => {
  expect(decidingUndoStepFor(started, { ...started, phase: 'explore' }, [])).toBeNull();
  expect(decidingUndoStepFor(board({}), board({ decisionsStarted: true }), [])).not.toBeNull();
});

test('an action that puts another point in focus has a step', () => {
  expect(decidingUndoStepFor(started, { ...started, focusDecisionId: 'D2' }, [])).toMatchObject({ before: { focusDecisionId: 'D1' } });
});

test('puts back what the action changed', () => {
  expect(undoneOn(started)).toMatchObject({ decisionsStarted: false, focusDecisionId: null, phase: 'explore' });
});

test('leaves each field that has another value since', () => {
  expect(undoneOn({ ...started, phase: 'plan' })).toMatchObject({ decisionsStarted: false, focusDecisionId: null, phase: 'plan' });
  const later = { ...started, decisions: [...started.decisions, decision('D2', 'open')], focusDecisionId: 'D2' };
  expect(undoneOn(later)).toMatchObject({ focusDecisionId: 'D2', phase: 'explore' });
});

test('leaves a field that the action did not change', () => {
  const step = stepOf(started, { ...started, focusDecisionId: 'D1' });
  const now = structuredClone({ ...started, phase: 'plan' as const });
  undoDecidingStep(now, step);

  expect(now).toMatchObject({ phase: 'plan', focusDecisionId: 'D1', decisionsStarted: true });
});

test('puts no point in focus that is not on the list', () => {
  const both = { ...started, decisions: [decision('D1', 'open'), decision('D2', 'open')] };
  const step = stepOf(both, { ...both, focusDecisionId: 'D2' }, ['D2']);
  const withoutFirst = structuredClone({ ...both, decisions: [decision('D2', 'open')], focusDecisionId: 'D2' });
  undoDecidingStep(withoutFirst, step);
  expect(withoutFirst.focusDecisionId).toBe('D2');
  const withoutBoth = structuredClone({ ...both, decisions: [], focusDecisionId: 'D2' });
  undoDecidingStep(withoutBoth, step);
  expect(withoutBoth.focusDecisionId).toBeNull();
});

describe('deciding went on since it started', () => {
  const step = stepOf(unstarted, started);
  const wentOn = (...decisions: Decision[]) => decidingWentOnSince({ ...started, decisions }, step);

  test('when a point was raised or got another state', () => {
    expect(wentOn(decision('D1', 'open'), decision('D2', 'open'))).toBe(true);

    for (const state of ['answered', 'decided', 'dropped', 'parked', 'waiting', 'toCheck'] as const) expect(wentOn(decision('D1', state))).toBe(true);
  });

  test('but not when a point was only prepared or taken off the list', () => {
    expect(wentOn({ ...decision('D1', 'open'), whyItMatters: 'It holds everything' })).toBe(false);
    expect(wentOn()).toBe(false);
  });

  test('and not by a point that was settled before it started', () => {
    const settledBefore = { ...started, decisions: [decision('D1', 'decided')] };

    expect(decidingWentOnSince(settledBefore, stepOf({ ...settledBefore, decisionsStarted: false }, settledBefore))).toBe(false);
  });

  test('which only matters to the action that started it', () => {
    expect(decidingWentOnSince({ ...started, decisions: [decision('D1', 'decided')] }, stepOf(started, started))).toBe(false);
  });
});
