import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { Decision } from '../../shared/board.ts';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import { ScratchBoard } from '../testing/ScratchBoard.ts';

/** What a point names must be there: the points it depends on, and the options that its position and answer chose. */

let scratch: ScratchBoard;

const option = (key: string, label: string) => ({ key, label, caseFor: '', caseAgainst: '', leadsTo: '' });

beforeEach(() => {
  scratch = new ScratchBoard();
  scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage', options: [option('A', 'A file'), option('B', 'A database')], positionOption: 'B' }, { title: 'Format' }, { kind: 'assumptions', assumptions: [{ text: 'One user' }] }] });
});

afterEach(() => scratch.remove());

describe('what a point depends on', () => {
  test('is stored once and as the board writes it, whatever the case', () => {
    scratch.claude({ type: 'updateDecision', decision: 'D2', dependsOn: [' d1', 'a', 'D1'] }, { type: 'addDecision', title: 'Editor', dependsOn: ['d2'] });

    expect([scratch.decision('D2').dependsOn, scratch.decision('D3').dependsOn]).toEqual([['D1', 'A'], ['D2']]);
    expect(scratch.owner({ type: 'answerDecision', decision: 'D1', option: 'A' })).toEqual(['answered D1: option A (A file); may affect D2, D3']);
  });

  test('is refused for a point that is not on the board, and for the point itself', () => {
    const before = structuredClone(scratch.board);

    expect(() => scratch.claude({ type: 'updateDecision', decision: 'D1', dependsOn: ['D2', 'D9'] })).toThrow(new BoardActionError('D1 cannot depend on D9, which is not on the board'));
    expect(() => scratch.claude({ type: 'addDecision', title: 'Editor', dependsOn: ['D9'] })).toThrow(new BoardActionError('D3 cannot depend on D9, which is not on the board'));
    expect(() => scratch.claude({ type: 'updateDecision', decision: 'D1', dependsOn: ['d1 '] })).toThrow(new BoardActionError('D1 cannot depend on itself'));
    expect(() => scratch.claude({ type: 'addDecision', title: 'Editor', dependsOn: ['d3'] })).toThrow(new BoardActionError('D3 cannot depend on itself'));
    expect(scratch.board).toEqual(before);
  });
});

describe('the options', () => {
  test('have a trimmed key each, and no two the same', () => {
    scratch.claude({ type: 'updateDecision', decision: 'D2', options: [option(' x ', 'JSON'), option(' ', 'YAML')] });
    expect(scratch.decision('D2').options.map(({ key }) => key)).toEqual(['X', 'B']);

    expect(() => scratch.claude({ type: 'updateDecision', decision: 'D2', options: [option('A', 'JSON'), option(' a', 'YAML')] })).toThrow(new BoardActionError('D2 has more than one option A'));
    expect(() => scratch.claude({ type: 'updateDecision', decision: 'D2', options: [option('B', 'JSON'), option('', 'YAML')] })).toThrow(new BoardActionError('D2 has more than one option B'));
  });

  test('take the position and the answer along when the one they name is gone, and an answered point opens again', () => {
    scratch.owner({ type: 'answerDecision', decision: 'D1', option: 'B', text: 'If it is fast' });

    expect(scratch.claude({ type: 'updateDecision', decision: 'D1', options: [option('A', 'A file')] })).toEqual(['updated D1 (options, answer cleared)']);
    expect(scratch.decision('D1')).toMatchObject({ state: 'open', positionOptionKey: null, answer: null });
  });

  test('leave a position and an answer that still name one, or that name none', () => {
    scratch.owner({ type: 'answerDecision', decision: 'D1', option: 'B' }, { type: 'answerDecision', decision: 'D2', text: 'JSON' });
    const replaced = [option('b', 'A database'), option('C', 'A service')];
    scratch.claude({ type: 'updateDecision', decision: 'D1', options: replaced }, { type: 'updateDecision', decision: 'D2', options: replaced });

    expect(scratch.decision('D1')).toMatchObject({ state: 'answered', positionOptionKey: 'B', answer: { optionKey: 'B', text: null } });
    expect(scratch.decision('D2')).toMatchObject({ state: 'answered', answer: { optionKey: null, text: 'JSON' } });
  });

  test('of a decided point leave it decided without the option', () => {
    scratch.claude({ type: 'decide', decision: 'D1', option: 'B', outcome: 'A database' }, { type: 'updateDecision', decision: 'D1', options: [option('A', 'A file')] });

    expect(scratch.decision('D1')).toMatchObject({ state: 'decided', outcome: 'A database', answer: null });
  });
});

describe('the kind and the title', () => {
  test('a change of the kind alone is told', () => {
    expect(scratch.claude({ type: 'updateDecision', decision: 'D1', kind: 'redLine' })).toEqual(['updated D1 (kind)']);
    expect(scratch.decision('D1').kind).toBe('redLine');
  });

  test('the kind of the working assumptions belongs to their group alone', () => {
    expect(() => scratch.claude({ type: 'updateDecision', decision: 'D1', kind: 'assumptions' })).toThrow(new BoardActionError('D1 cannot be of the kind "assumptions": that is the group A alone'));
    expect(() => scratch.claude({ type: 'updateDecision', decision: 'A', kind: 'raised' })).toThrow(new BoardActionError('A holds the working assumptions, so its kind stays "assumptions"'));
    expect(scratch.claude({ type: 'updateDecision', decision: 'A', kind: 'assumptions' })).toEqual(['updated A (kind)']);
  });

  test('the group without a title gets the default one', () => {
    for (const title of ['', ' ', null]) {
      scratch.claude({ type: 'removeDecision', decision: 'A' });
      scratch.send([{ type: 'addDecision', kind: 'assumptions', title }]);
      expect(scratch.decision('A').title).toBe('Working assumptions');
    }

    scratch.claude({ type: 'updateDecision', decision: 'A', title: 'Taken for granted' }, { type: 'updateDecision', decision: 'A', title: ' ' });
    expect(scratch.decision('A').title).toBe('Working assumptions');
  });
});

describe('a point that is settled no more', () => {
  test('loses the outcome when an update opens it, or lets it wait for a fact', () => {
    const decide = { type: 'decide', decision: 'D1', outcome: 'A file' } as const;

    scratch.claude(decide, { type: 'updateDecision', decision: 'D1', state: 'open' });
    expect(scratch.decision('D1')).toMatchObject({ state: 'open', outcome: null });
    scratch.claude(decide, { type: 'updateDecision', decision: 'D1', waitingOn: 'The size' });
    expect(scratch.decision('D1')).toMatchObject({ state: 'waiting', waitingOn: 'The size', outcome: null });
    scratch.claude({ type: 'updateDecision', decision: 'D1', state: 'open' });
    expect(scratch.decision('D1')).toMatchObject({ state: 'open', waitingOn: null });
  });

  test('keeps the outcome as long as it is only to be checked', () => {
    scratch.claude({ type: 'decide', decision: 'D1', outcome: 'A file' }, { type: 'updateDecision', decision: 'D1', state: 'toCheck' });

    expect(scratch.decision('D1').outcome).toBe('A file');
  });

  test('the working assumptions open when Claude replaces them', () => {
    scratch.owner({ type: 'confirmAssumptions', assumptions: [{ index: 0, text: 'One user' }] });
    scratch.claude({ type: 'updateDecision', decision: 'A', assumptions: [{ text: 'Two users' }] });

    expect(scratch.decision('A')).toMatchObject({ state: 'open', outcome: null, assumptions: [{ text: 'Two users', confirmed: false }] });
  });
});

test('a board from before these rules opens, and its option is found by its key', () => {
  const stored = structuredClone(scratch.board);

  const [first, second] = stored.decisions;
  Object.assign(first ?? {}, { dependsOn: ['d9', 'D1'], options: [{ ...option('b ', 'A database'), author: 'claude' }, { ...option('b', 'A file'), author: 'claude' }], positionOptionKey: 'Z', kind: 'assumptions' } satisfies Partial<Decision>);
  Object.assign(second ?? {}, { state: 'parked', awaitingRecheck: 'D9', waitingOn: 'The size', outcome: 'JSON' } satisfies Partial<Decision>);
  scratch.writeFile(JSON.stringify(stored));
  scratch.reopen();

  expect(scratch.board.decisions).toEqual(stored.decisions);
  expect(scratch.owner({ type: 'answerDecision', decision: 'D1', option: 'B' })).toEqual(['answered D1: option b (A database)']);
});
