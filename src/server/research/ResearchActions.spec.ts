import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import { ScratchBoard } from '../testing/ScratchBoard.ts';

/** Research is asked for, started, finished and attached; a separate agent reviews it, or the plan. */

let scratch: ScratchBoard;

beforeEach(() => {
  scratch = new ScratchBoard();
  scratch.claude({ type: 'addIdea', label: 'Outcomes' }, { type: 'addDecision', title: 'Storage' });
});

afterEach(() => scratch.remove());

test('asking for research is a request, about an idea or on its own', () => {
  expect(scratch.owner({ type: 'requestResearch', question: ' What is usual? ', idea: 'Outcomes' })).toEqual(['asked Claude to research "What is usual?" about "Outcomes" (idea id outcomes)']);
  expect(scratch.owner({ type: 'requestResearch', question: 'What is new?' })).toEqual(['asked Claude to research "What is new?"']);
  expect(scratch.board).toMatchObject({ research: [], history: [{}, {}, { kind: 'request' }, { kind: 'request' }] });
  expect(() => scratch.owner({ type: 'requestResearch', question: '' })).toThrow(new BoardActionError('"question" must be a non-empty text'));
  expect(() => scratch.owner({ type: 'requestResearch', question: 'What?', idea: 'Missing' })).toThrow(new BoardActionError('No idea matches "Missing"'));
});

test('a request for research is one line, also for a question of more', () => {
  expect(scratch.owner({ type: 'requestResearch', question: 'What is usual?\n\nAnd what is new?' })).toEqual(['asked Claude to research "What is usual? And what is new?"']);
  expect(scratch.board.history.at(-1)?.summary).toBe('asked Claude to research "What is usual? And what is new?"');
});

describe('a research item', () => {
  test('starts as running, with the next number', () => {
    expect(scratch.claude({ type: 'addResearch', question: ' What is usual? ', title: ' Usual ', ideas: ['Outcomes'], decisions: ['d1'] }, { type: 'addResearch', question: 'What is new?' }))
      .toEqual(['started research R1: "What is usual?"', 'started research R2: "What is new?"']);

    expect(scratch.board.research[0]).toEqual({
      id: 'R1', question: 'What is usual?', title: 'Usual', state: 'running', askedBy: 'claude', summary: '', body: '', sources: [], ideaIds: ['outcomes'], decisionIds: ['D1'], revision: 2,
    });
    expect(scratch.research('R2')).toMatchObject({ title: '', ideaIds: [], decisionIds: [] });
  });

  test('is refused without a question and for an unknown idea or decision', () => {
    expect(() => scratch.claude({ type: 'addResearch', question: ' ' })).toThrow(new BoardActionError('"question" must be a non-empty text'));
    expect(() => scratch.claude({ type: 'addResearch', question: 'What?', ideas: ['Missing'] })).toThrow(new BoardActionError('No idea matches "Missing"'));
    expect(() => scratch.claude({ type: 'addResearch', question: 'What?', decisions: ['D9'] })).toThrow(new BoardActionError('No decision D9'));
  });

  test('is finished, and finished again with other findings', () => {
    scratch.claude({ type: 'addResearch', question: 'What is usual?', title: 'Usual' });

    expect(scratch.claude({ type: 'completeResearch', research: ' r1', summary: ' A file ', body: ' # Findings ', sources: [{ title: ' Example ', url: 'https://example.com' }] }))
      .toEqual(['finished research R1: A file']);
    expect(scratch.research('R1')).toMatchObject({ state: 'done', title: 'Usual', summary: 'A file', body: '# Findings', sources: [{ title: 'Example', url: 'https://example.com' }], revision: 3 });
    scratch.claude({ type: 'completeResearch', research: 'R1', summary: 'A database', title: 'Storage' });
    expect(scratch.research('R1')).toMatchObject({ title: 'Storage', summary: 'A database', body: '', sources: [], revision: 4 });
  });

  test('is not finished without a summary or with half a source', () => {
    scratch.claude({ type: 'addResearch', question: 'What is usual?' });
    const complete = { type: 'completeResearch', research: 'R1', summary: 'A file' } as const;

    expect(() => scratch.claude({ ...complete, research: 'R9' })).toThrow(new BoardActionError('No research R9'));
    expect(() => scratch.claude({ ...complete, summary: '' })).toThrow(new BoardActionError('"summary" must be a non-empty text'));
    expect(() => scratch.send([{ ...complete, sources: [{ url: 'https://example.com' }] }])).toThrow(new BoardActionError('"source title" must be a non-empty text'));
    expect(() => scratch.send([{ ...complete, sources: [{ title: 'Example' }] }])).toThrow(new BoardActionError('"source url" must be a non-empty text'));
    expect(scratch.research('R1').state).toBe('running');
  });

  test('is attached to more ideas and decisions, each once', () => {
    scratch.claude({ type: 'addResearch', question: 'What is usual?', ideas: ['Outcomes'] });

    expect(scratch.claude({ type: 'attachResearch', research: 'R1', ideas: ['Outcomes'], decisions: ['D1'] })).toEqual(['attached research R1 to outcomes, D1']);
    expect(scratch.research('R1')).toMatchObject({ ideaIds: ['outcomes'], decisionIds: ['D1'], revision: 3 });
    expect(scratch.claude({ type: 'attachResearch', research: 'R1' })).toEqual(['attached research R1 to nothing']);
  });
});

describe('a review', () => {
  test('of research runs and ends with a verdict', () => {
    scratch.claude({ type: 'addResearch', question: 'What is usual?' });

    expect(scratch.claude({ type: 'startReview', target: 'r1' })).toEqual(['started a separate review of r1']);
    expect(scratch.research('R1').review).toEqual({ state: 'running', verdict: null, notes: '' });
    expect(scratch.claude({ type: 'completeReview', target: 'R1', verdict: 'corrected', notes: ' One source is old ' })).toEqual(['review of R1: corrected']);
    expect(scratch.research('R1')).toMatchObject({ review: { state: 'done', verdict: 'corrected', notes: 'One source is old' }, revision: 4 });
  });

  test('of the plan needs a plan', () => {
    expect(() => scratch.claude({ type: 'startReview', target: 'plan' })).toThrow(new BoardActionError('There is no plan to review yet'));
    scratch.claude({ type: 'setPlan', markdown: '# Plan' });
    scratch.claude({ type: 'startReview', target: ' Plan' });
    expect(scratch.board.plan).toMatchObject({ review: { state: 'running' }, revision: 3 });
    scratch.claude({ type: 'completeReview', target: 'plan', verdict: 'holds' });
    expect(scratch.board.plan?.review).toEqual({ state: 'done', verdict: 'holds', notes: '' });
  });

  test('is refused for an unknown verdict and an unknown target', () => {
    expect(() => scratch.send([{ type: 'completeReview', target: 'R9', verdict: 'fine' }])).toThrow(new BoardActionError('Unknown verdict "fine"'));
    expect(() => scratch.claude({ type: 'startReview', target: 'R9' })).toThrow(new BoardActionError('No research R9'));
  });
});
