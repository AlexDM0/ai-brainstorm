import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { ScratchBoard } from '../testing/ScratchBoard.ts';

/** The state of a point says something about its answer, its assumptions and its check, so an undo may not mix those of two moments. */

const ONE_READER = { index: 0, text: 'One reader' };
const ONE_FILE = { index: 1, text: 'One file' };

let scratch: ScratchBoard;

beforeEach(() => {
  scratch = new ScratchBoard();
});

afterEach(() => scratch.remove());

const kept = (id: string) => ({ undone: false, keptIn: [id], summaries: [expect.stringContaining(`could not undo, because "${id}" changed since: `)] });

describe('the group of working assumptions', () => {
  beforeEach(() => {
    scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Assumed', kind: 'assumptions', assumptions: [{ text: 'One reader' }, { text: 'One file' }] }] });
  });

  test('is not decided again over assumptions that Claude replaced since', () => {
    scratch.owner({ type: 'confirmAssumptions', assumptions: [ONE_READER, ONE_FILE] });
    scratch.owner({ type: 'reopenDecision', decision: 'A' });
    scratch.claude({ type: 'updateDecision', decision: 'A', assumptions: [{ text: 'Many readers' }] });

    expect(scratch.store.undo()).toMatchObject(kept('A'));
    expect(scratch.decision('A')).toMatchObject({ state: 'open', outcome: null, assumptions: [{ text: 'Many readers', confirmed: false }] });
  });

  test('is not decided again over new assumptions when the action of User left the assumptions alone', () => {
    scratch.owner({ type: 'confirmAssumptions', assumptions: [ONE_READER, ONE_FILE] });
    scratch.owner({ type: 'dropDecision', decision: 'A' });
    scratch.claude({ type: 'updateDecision', decision: 'A', assumptions: [{ text: 'Many readers' }] });

    expect(scratch.store.undo()).toMatchObject(kept('A'));
    expect(scratch.decision('A').state).toBe('dropped');
  });

  test('keeps an assumption confirmed once Claude decided the group', () => {
    scratch.owner({ type: 'confirmAssumptions', assumptions: [ONE_READER] });
    scratch.claude({ type: 'confirmAssumptions', assumptions: [ONE_FILE] });

    expect(scratch.store.undo()).toMatchObject(kept('A'));
    scratch.owner({ type: 'reopenDecision', decision: 'A' });
    scratch.owner({ type: 'confirmAssumptions', assumptions: [ONE_READER] });
    scratch.claude({ type: 'decide', decision: 'A', outcome: 'Good enough' });

    expect(scratch.store.undo()).toMatchObject(kept('A'));
    expect(scratch.decision('A')).toMatchObject({ state: 'decided', assumptions: [{ confirmed: true }, { confirmed: false }] });
  });

  test('is decided again, with each assumption confirmed, when Claude changed something else', () => {
    scratch.owner({ type: 'confirmAssumptions', assumptions: [ONE_READER, ONE_FILE] });
    scratch.owner({ type: 'reopenDecision', decision: 'A' });
    scratch.claude({ type: 'updateDecision', decision: 'A', title: 'What we assume' });

    expect(scratch.store.undo()).toMatchObject({ undone: true, keptIn: [] });
    expect(scratch.decision('A')).toMatchObject({ title: 'What we assume', state: 'decided', assumptions: [{ confirmed: true }, { confirmed: true }] });
  });
});

describe('a point that waits for a check', () => {
  beforeEach(() => {
    scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage' }, { title: 'Format', dependsOn: ['D1'] }] });
  });

  test('gets no mark back when Claude parked it after User dropped it', () => {
    scratch.owner({ type: 'answerDecision', decision: 'D1', text: 'A file' });
    scratch.owner({ type: 'dropDecision', decision: 'D2' });
    scratch.claude({ type: 'parkDecision', decision: 'D2' });

    expect(scratch.store.undo()).toMatchObject(kept('D2'));
    expect(scratch.decision('D2')).toMatchObject({ state: 'parked', awaitingRecheck: null });
  });

  test('gets no mark back when Claude parked it after User said that it still holds', () => {
    scratch.owner({ type: 'answerDecision', decision: 'D1', text: 'A file' });
    scratch.owner({ type: 'confirmCurrent', decisions: ['D2'] });
    scratch.claude({ type: 'parkDecision', decision: 'D2' });

    expect(scratch.store.undo()).toMatchObject(kept('D2'));
    expect(scratch.decision('D2')).toMatchObject({ state: 'parked', awaitingRecheck: null });
  });

  test('gets its mark back together with its state when nothing changed since', () => {
    scratch.owner({ type: 'answerDecision', decision: 'D1', text: 'A file' });
    scratch.owner({ type: 'dropDecision', decision: 'D2' });

    expect(scratch.store.undo()).toMatchObject({ undone: true, keptIn: [] });
    expect(scratch.decision('D2')).toMatchObject({ state: 'open', awaitingRecheck: 'D1' });
  });

  test('is not parked again once an answer marked it', () => {
    scratch.claude({ type: 'parkDecision', decision: 'D2' });
    scratch.owner({ type: 'reopenDecision', decision: 'D2' });
    scratch.claude({ type: 'answerDecision', decision: 'D1', text: 'A file' });

    expect(scratch.store.undo()).toMatchObject(kept('D2'));
    expect(scratch.decision('D2')).toMatchObject({ state: 'open', awaitingRecheck: 'D1' });
  });

  test('loses its answer in an undo when Claude only cleared the mark', () => {
    scratch.owner({ type: 'answerDecision', decision: 'D1', text: 'A file' });
    scratch.owner({ type: 'answerDecision', decision: 'D2', text: 'JSON' });
    scratch.claude({ type: 'confirmCurrent', decisions: ['D2'] });

    expect(scratch.store.undo()).toMatchObject({ undone: true, keptIn: [] });
    expect(scratch.decision('D2')).toMatchObject({ state: 'open', answer: null, awaitingRecheck: null });
  });

  test('does not hold back the answer that marked it when Claude only cleared the mark', () => {
    scratch.owner({ type: 'answerDecision', decision: 'D1', text: 'A file' });
    scratch.claude({ type: 'confirmCurrent', decisions: ['D2'] });

    expect(scratch.store.undo()).toMatchObject({ undone: true, keptIn: [] });
    expect(scratch.board.decisions).toMatchObject([{ state: 'open', answer: null }, { state: 'open', awaitingRecheck: null }]);
  });
});

test('a second answer stays, with the mark that it gave, once Claude decided on it', () => {
  scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage' }, { title: 'Format', dependsOn: ['D1'] }] });
  scratch.owner({ type: 'answerDecision', decision: 'D1', text: 'A file' });
  scratch.claude({ type: 'confirmCurrent', decisions: ['D2'] });
  scratch.owner({ type: 'answerDecision', decision: 'D1', text: 'A database' });
  scratch.claude({ type: 'decide', decision: 'D1', outcome: 'A database' });

  expect(scratch.store.undo()).toMatchObject(kept('D1'));
  expect(scratch.board.decisions).toMatchObject([{ state: 'decided', answer: { text: 'A database' } }, { awaitingRecheck: 'D1' }]);
});

test('a decided point gets no mark back when its earlier answer cannot come back', () => {
  const options = ['A', 'B'].map((key) => ({ key, label: `Option ${key}`, caseFor: '', caseAgainst: '', leadsTo: '' }));
  scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage' }, { title: 'Format', dependsOn: ['D1'], options }] });
  scratch.owner({ type: 'answerDecision', decision: 'D2', option: 'B' });
  scratch.owner({ type: 'answerDecision', decision: 'D1', text: 'A file' });
  scratch.owner({ type: 'decide', decision: 'D2', option: 'A', outcome: 'The first' });
  scratch.claude({ type: 'updateDecision', decision: 'D2', options: options.slice(0, 1) });

  expect(scratch.store.undo()).toMatchObject(kept('D2'));
  expect(scratch.decision('D2')).toMatchObject({ state: 'decided', answer: { optionKey: 'A' }, awaitingRecheck: null });
});

test('a point is not parked again by an undo that leaves its mark', () => {
  scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage' }, { title: 'Format', dependsOn: ['D1'] }] }, { type: 'parkDecision', decision: 'D2' });
  scratch.owner({ type: 'reopenDecision', decision: 'D2' }, { type: 'answerDecision', decision: 'D1', text: 'A file' });
  scratch.claude({ type: 'decide', decision: 'D1', outcome: 'A file' });

  expect(scratch.store.undo()).toMatchObject({ undone: false, keptIn: ['D1', 'D2'] });
  expect(scratch.decision('D2')).toMatchObject({ state: 'open', awaitingRecheck: 'D1' });
});
