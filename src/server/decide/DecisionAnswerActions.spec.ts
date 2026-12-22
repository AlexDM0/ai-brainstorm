import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import { ScratchBoard } from '../testing/ScratchBoard.ts';

/** From an answer to a settled point and back. An answer or a reopened point reaches the points that rest on it. */

let scratch: ScratchBoard;

beforeEach(() => {
  scratch = new ScratchBoard();
  const option = { caseFor: '', caseAgainst: '', leadsTo: '' };

  scratch.claude({
    type:      'proposeDecisions',
    decisions: [
      { title: 'Storage', options: [{ ...option, key: 'A', label: 'A file' }, { ...option, key: 'B', label: 'A database' }] },
      { title: 'Format', dependsOn: ['D1'] },
      { title: 'Editor', dependsOn: ['D2', 'D1'] },
      { title: 'Audience' },
    ],
  });
});

afterEach(() => scratch.remove());

describe('answering', () => {
  test('is a request with the option and the text, and marks what depends on it, also through others', () => {
    scratch.claude({ type: 'updateDecision', decision: 'D1', claudeReply: 'Which one?' });

    expect(scratch.owner({ type: 'answerDecision', decision: 'D1', option: ' b', text: ' If it is fast ' }))
      .toEqual(['answered D1: option B (A database), "If it is fast"; may affect D2, D3']);
    expect(scratch.decision('D1')).toMatchObject({ state: 'answered', answer: { optionKey: 'B', text: 'If it is fast' }, claudeReply: null });
    expect(scratch.board.decisions.map((decision) => decision.awaitingRecheck)).toEqual([null, 'D1', 'D1', undefined]);
    expect(scratch.board.history.at(-1)?.kind).toBe('request');
  });

  test('takes an option or a text alone', () => {
    expect(scratch.owner({ type: 'answerDecision', decision: 'D4', text: 'Everyone' })).toEqual(['answered D4: "Everyone"']);
    expect(scratch.decision('D4').answer).toEqual({ optionKey: null, text: 'Everyone' });
    scratch.claude({ type: 'dropDecision', decision: 'D2' });
    expect(scratch.owner({ type: 'answerDecision', decision: 'D1', option: 'A' })).toEqual(['answered D1: option A (A file); may affect D3']);
    expect(scratch.decision('D2').awaitingRecheck).toBeNull();
  });

  test('is told on one line, also when the text or the label of the option has more', () => {
    scratch.claude({ type: 'updateDecision', decision: 'D4', options: [{ key: 'A', label: 'Every\none', caseFor: '', caseAgainst: '', leadsTo: '' }] });

    expect(scratch.owner({ type: 'answerDecision', decision: 'D4', option: 'A', text: 'For now\r\nat least' })).toEqual(['answered D4: option A (Every one), "For now at least"']);
    expect(scratch.board.history.at(-1)?.summary).toBe('answered D4: option A (Every one), "For now at least"');
    expect(scratch.decision('D4').answer?.text).toBe('For now\r\nat least');
  });

  test('marks no parked point, but does mark what depends on it', () => {
    scratch.claude({ type: 'updateDecision', decision: 'D3', dependsOn: ['D2'] }, { type: 'parkDecision', decision: 'D2' });

    expect(scratch.owner({ type: 'answerDecision', decision: 'D1', option: 'A' })).toEqual(['answered D1: option A (A file); may affect D3']);
    expect(scratch.decision('D2').awaitingRecheck ?? null).toBeNull();
  });

  test('replaces what was decided before', () => {
    scratch.claude({ type: 'decide', decision: 'D1', outcome: 'A file' });
    scratch.owner({ type: 'answerDecision', decision: 'D1', option: 'B' });

    expect(scratch.decision('D1')).toMatchObject({ state: 'answered', outcome: null });
  });

  test('is refused without an option and a text, and for an unknown option', () => {
    expect(() => scratch.owner({ type: 'answerDecision', decision: 'D1', text: ' ' })).toThrow(new BoardActionError('An answer needs an option or a text'));
    expect(() => scratch.owner({ type: 'answerDecision', decision: 'D1', option: 'C' })).toThrow(new BoardActionError('D1 has no option C'));
  });

  test('ends for points that depend on each other', () => {
    scratch.claude({ type: 'updateDecision', decision: 'D1', dependsOn: ['D3'] });

    expect(scratch.owner({ type: 'answerDecision', decision: 'D1', option: 'A' })).toEqual(['answered D1: option A (A file); may affect D2, D3']);
  });

  test('is undone together with the marks it left', () => {
    scratch.owner({ type: 'answerDecision', decision: 'D1', option: 'A' });
    scratch.store.undo();

    expect(scratch.board.decisions.map(({ state, answer, awaitingRecheck }) => ({ state, answer, awaitingRecheck }))).toEqual(
      Array.from({ length: 4 }, () => ({ state: 'open', answer: null, awaitingRecheck: undefined })),
    );
  });
});

describe('checking again', () => {
  beforeEach(() => void scratch.owner({ type: 'answerDecision', decision: 'D1', option: 'A' }));

  test('Claude confirms that points are still current', () => {
    expect(scratch.claude({ type: 'confirmCurrent', decisions: ['D2', 'd3'] })).toEqual(['checked D2, D3: still current']);
    expect(scratch.board.decisions.map((decision) => decision.awaitingRecheck)).toEqual([undefined, null, null, undefined]);
    expect(() => scratch.claude({ type: 'confirmCurrent', decisions: ['D9'] })).toThrow(new BoardActionError('No decision D9'));
  });

  test('an update or a decision also ends the wait', () => {
    scratch.claude({ type: 'updateDecision', decision: 'D2', position: 'JSON' }, { type: 'decide', decision: 'D3', outcome: 'No editor' });

    expect([scratch.decision('D2').awaitingRecheck, scratch.decision('D3').awaitingRecheck]).toEqual([null, null]);
  });
});

describe('deciding', () => {
  test('records the outcome and ends the wait for a fact', () => {
    scratch.claude({ type: 'updateDecision', decision: 'D1', waitingOn: 'The size' });

    expect(scratch.claude({ type: 'decide', decision: 'D1', outcome: ' A file, it is simple ' })).toEqual(['decided D1: A file, it is simple']);
    expect(scratch.decision('D1')).toMatchObject({ state: 'decided', outcome: 'A file, it is simple', waitingOn: null, answer: null });
  });

  test('can name the option, and keeps the text of the answer', () => {
    scratch.owner({ type: 'answerDecision', decision: 'D1', option: 'A', text: 'For now' });
    scratch.claude({ type: 'decide', decision: 'D1', outcome: 'A database', option: 'b' });

    expect(scratch.decision('D1').answer).toEqual({ optionKey: 'B', text: 'For now' });
  });

  test('is refused without an outcome and for an unknown option', () => {
    expect(() => scratch.claude({ type: 'decide', decision: 'D1', outcome: '' })).toThrow(new BoardActionError('"outcome" must be a non-empty text'));
    expect(() => scratch.claude({ type: 'decide', decision: 'D1', outcome: 'Done', option: 'C' })).toThrow(new BoardActionError('D1 has no option C'));
  });
});

test('reopening a point ends the wait for a fact', () => {
  scratch.claude({ type: 'updateDecision', decision: 'D1', waitingOn: 'The size' });
  scratch.owner({ type: 'reopenDecision', decision: 'D1' });

  expect(scratch.decision('D1')).toMatchObject({ state: 'open', waitingOn: null, outcome: null });
});

test('reopening a point clears its answer, focuses it and marks the decided points that rest on it', () => {
  scratch.owner({ type: 'answerDecision', decision: 'D1', option: 'A' });
  scratch.claude({ type: 'decide', decision: 'D1', outcome: 'A file' }, { type: 'decide', decision: 'D2', outcome: 'JSON' });

  expect(scratch.owner({ type: 'reopenDecision', decision: 'D1' })).toEqual(['reopened D1 "Storage"; to check: D2']);
  expect(scratch.board).toMatchObject({
    focusDecisionId: 'D1', decisions: [{ state: 'open', outcome: null, answer: null, claudeReply: null }, { state: 'toCheck', outcome: 'JSON' }, { state: 'open' }, {}],
  });
  expect(scratch.owner({ type: 'reopenDecision', decision: 'D4' })).toEqual(['reopened D4 "Audience"']);
});
