import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import { ScratchBoard } from '../testing/ScratchBoard.ts';

/** User asks for the plan, follows its progress and comments on it; Claude writes it and resolves the comments. */

let scratch: ScratchBoard;

beforeEach(() => {
  scratch = new ScratchBoard();
});

afterEach(() => scratch.remove());

test('asking for the plan is a request, and Claude tells how far it is', () => {
  expect(scratch.owner({ type: 'requestPlan' })).toEqual(['asked Claude to write the plan']);
  expect(scratch.board).toMatchObject({ planRequested: true, planProgress: 'Starting', phase: 'plan', history: [{ kind: 'request' }] });
  expect(scratch.claude({ type: 'setPlanProgress', step: ' Drafting ' })).toEqual(['plan: Drafting']);
  expect(scratch.board).toMatchObject({ planRequested: true, planProgress: 'Drafting' });
  expect(scratch.claude({ type: 'setPlanProgress', step: null })).toEqual(['plan: done']);
  expect(scratch.board).toMatchObject({ planRequested: false, planProgress: null });
});

test('the plan is written and rewritten, and its comments stay', () => {
  expect(scratch.claude({ type: 'setPlan', markdown: ' # Plan ' })).toEqual(['wrote the plan']);
  expect(scratch.board.plan).toEqual({ comments: [], markdown: '# Plan', updatedNote: null, revision: 1 });
  scratch.owner({ type: 'commentOnPlan', blockIndex: 0, excerpt: 'Plan', text: 'Shorter' });
  expect(scratch.claude({ type: 'setPlan', markdown: '# Short plan', updatedNote: 'Made it shorter' })).toEqual(['rewrote the plan: Made it shorter']);
  expect(scratch.board.plan).toMatchObject({ comments: [{ id: 'C1' }], markdown: '# Short plan', updatedNote: 'Made it shorter', revision: 3 });
  expect(() => scratch.claude({ type: 'setPlan', markdown: '' })).toThrow(new BoardActionError('"markdown" must be a non-empty text'));
});

describe('the review of the plan', () => {
  const write = (markdown: string) => scratch.claude({ type: 'setPlan', markdown });
  const complete = () => scratch.claude({ type: 'completeReview', target: 'plan', verdict: 'corrected', notes: 'One gap' });

  beforeEach(() => void scratch.claude({ type: 'setPlan', markdown: '# Plan' }, { type: 'startReview', target: 'plan' }));

  test('stays with the rewrite that takes in what it found, and not with the next one', () => {
    complete();
    write('# Corrected plan');
    expect(scratch.board.plan?.review).toMatchObject({ state: 'done', verdict: 'corrected', notes: 'One gap' });
    write('# Another plan');
    expect(scratch.board.plan?.review ?? null).toBeNull();
  });

  test('goes also when the server restarted between the two rewrites', () => {
    complete();
    write('# Corrected plan');
    scratch.reopen();
    write('# Another plan');

    expect(scratch.board.plan?.review ?? null).toBeNull();
  });

  test('keeps running while the plan is rewritten, however often', () => {
    write('# Longer plan');
    write('# Longest plan');

    expect(scratch.board.plan?.review).toEqual({ state: 'running', verdict: null, notes: '' });
  });

  test('covers one rewrite again when the plan is reviewed again', () => {
    complete();
    write('# Corrected plan');
    scratch.claude({ type: 'startReview', target: 'plan' });
    complete();
    write('# Corrected again');

    expect(scratch.board.plan?.review).toMatchObject({ state: 'done' });
  });
});

describe('commenting', () => {
  beforeEach(() => void scratch.claude({ type: 'setPlan', markdown: '# Plan' }));

  test('is a request that names the part, and is resolved by its id', () => {
    const longExcerpt = 'x'.repeat(200);

    expect(scratch.owner({ type: 'commentOnPlan', blockIndex: 2, excerpt: ' The plan ', text: ' Shorter ' }, { type: 'commentOnPlan', blockIndex: 3, excerpt: longExcerpt, text: 'Longer' }))
      .toEqual(['commented on the plan (C1) at "The plan": Shorter', `commented on the plan (C2) at "${'x'.repeat(160)}": Longer`]);
    expect(scratch.board.plan).toMatchObject({ revision: 2, comments: [{ id: 'C1', blockIndex: 2, excerpt: 'The plan', text: 'Shorter', revision: 2 }, { id: 'C2' }] });
    expect(scratch.store.canUndo()).toBe(false);
    expect(scratch.claude({ type: 'resolvePlanComment', comment: ' c1' })).toEqual(['resolved plan comment C1']);
    expect(scratch.board.plan).toMatchObject({ revision: 3, comments: [{ id: 'C2' }] });
  });

  test('the id of a resolved comment is not given out again, also not after a restart or with another plan', () => {
    scratch.owner({ type: 'commentOnPlan', blockIndex: 0, excerpt: 'Plan', text: 'Shorter' });
    scratch.claude({ type: 'resolvePlanComment', comment: 'C1' }, { type: 'setPlan', markdown: '# Short plan' });
    scratch.reopen();

    expect(scratch.owner({ type: 'commentOnPlan', blockIndex: 0, excerpt: 'Plan', text: 'Longer' })).toEqual(['commented on the plan (C2) at "Plan": Longer']);
  });

  test('is told on one line, and kept as it was written', () => {
    expect(scratch.owner({ type: 'commentOnPlan', blockIndex: 0, excerpt: 'The\nplan', text: 'Shorter,\r\nplease' })).toEqual(['commented on the plan (C1) at "The plan": Shorter, please']);
    expect(scratch.board.history.at(-1)?.summary).toBe('commented on the plan (C1) at "The plan": Shorter, please');
    expect(scratch.board.plan?.comments?.[0]?.text).toBe('Shorter,\r\nplease');
  });

  test('is refused for a part that is not a whole number from 0', () => {
    const before = structuredClone(scratch.board);

    for (const blockIndex of [-1, 1.5, null]) {
      expect(() => scratch.send([{ type: 'commentOnPlan', blockIndex, excerpt: 'Plan', text: 'Shorter' }], 'owner')).toThrow(new BoardActionError('"blockIndex" must be a whole number from 0'));
    }

    expect(() => scratch.send([{ type: 'commentOnPlan', excerpt: 'Plan', text: 'Shorter' }], 'owner')).toThrow(new BoardActionError('"blockIndex" must be a whole number from 0'));
    expect(scratch.board).toEqual(before);
  });

  test('is refused without an excerpt or a text, and a comment that does not exist is not resolved', () => {
    expect(() => scratch.owner({ type: 'commentOnPlan', blockIndex: 0, excerpt: '', text: 'Shorter' })).toThrow(new BoardActionError('"excerpt" must be a non-empty text'));
    expect(() => scratch.owner({ type: 'commentOnPlan', blockIndex: 0, excerpt: 'Plan', text: '' })).toThrow(new BoardActionError('"text" must be a non-empty text'));
    expect(() => scratch.claude({ type: 'resolvePlanComment', comment: 'C9' })).toThrow(new BoardActionError('No plan comment C9'));
  });
});

test('without a plan there is nothing to comment on or to resolve', () => {
  expect(() => scratch.owner({ type: 'commentOnPlan', blockIndex: 0, excerpt: 'Plan', text: 'Shorter' })).toThrow(new BoardActionError('There is no plan to comment on'));
  expect(() => scratch.claude({ type: 'resolvePlanComment', comment: 'C1' })).toThrow(new BoardActionError('No plan comment C1'));
});
