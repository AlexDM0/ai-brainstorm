import { describe, expect, test } from 'bun:test';
import type { StoredBoard } from '../@types/BoardFileTypes.ts';
import { NumberCountUtil } from './NumberCountUtil.ts';

/**
 * A number must not be given out twice, also not on a board from before the numbers were counted. The history then helps, but
 * it is full of what people wrote, and an ordinary text such as "we added D300 to the milk" must not raise the count.
 */

const board = (fields: Partial<StoredBoard>): StoredBoard => ({ revision: 3, topic: 'Example topic', ...fields });
const told = (...summaries: string[]) => board({ history: summaries.map((summary) => ({ summary })) });

describe('without a count in the file', () => {
  test('the highest number on the board or among the removals counts, whatever the history lacks', () => {
    expect(NumberCountUtil.decisionCount(board({}))).toBe(0);
    expect(NumberCountUtil.decisionCount(board({
      decisions: [{ id: 'D2', title: 'Storage' }, { id: 'A', title: 'Working assumptions' }], removals: [{ kind: 'decision', id: 'D7' }, { kind: 'idea', id: 'D9' }],
    }))).toBe(7);
    expect(NumberCountUtil.planCommentCount(board({ plan: { markdown: '# Plan', comments: [{ id: 'C3', text: 'Shorter' }] } }))).toBe(3);
  });

  test('the history counts where it names a decision itself', () => {
    const cases: [string, number][] = [
      ['added D5 "Storage"', 5],
      ['undid: added D8 "Storage"', 8],
      ['updated D4 (title)', 4],
      ['decided D6: A file', 6],
      ['checked D2, A, D9: still current', 9],
      ['answered D3: "Yes"; may affect D4, D12', 12],
      ['reopened D3 "Storage"; to check: D4', 4],
      ['removed D11 "Storage" from the list', 11],
      ['proposed 3 decision points and started deciding: D1 "Storage"; A "Working assumptions"; D2 "Format"', 2],
    ];

    for (const [summary, count] of cases) expect({ summary, count: NumberCountUtil.decisionCount(told(summary)) }).toEqual({ summary, count });
  });

  test('the history counts where it names a comment itself', () => {
    expect(NumberCountUtil.planCommentCount(told('commented on the plan (C4) at "Plan": Shorter', 'resolved plan comment C6'))).toBe(6);
  });

  test('what people wrote does not count, in a quoted text, a label or a reason', () => {
    const cases: [string, number][] = [
      ['answered D1: "we added D300 to the milk"', 1],
      ['answered D1: "yes; may affect D300"', 1],
      ['added "Milk with added D300" (owner)', 0],
      ['added "added D300" (owner), builds on "D301"', 0],
      ['decided D1: keep it; D300 "drops" stay, we added D301', 1],
      ['decided D1: keep it; may affect D300', 1],
      ['proposed cutting "Milk": added D300 "drops"', 0],
      ['proposed 2 decision points and started deciding: D1 "Milk"; D2 "with "drops"; D300 "or more""', 2],
      ['finished research R1: decided D300: enough', 0],
    ];

    for (const [summary, count] of cases) expect({ summary, count: NumberCountUtil.decisionCount(told(summary)) }).toEqual({ summary, count });
    expect(NumberCountUtil.planCommentCount(told('commented on the plan (C1) at "Plan": see resolved plan comment C900', 'plan: resolved plan comment C900'))).toBe(1);
  });

  test('a number that is too long to be given out does not count', () => {
    expect(NumberCountUtil.decisionCount(board({ decisions: [{ id: 'D99999999999999999999', title: 'Storage' }] }))).toBe(0);
  });
});

describe('with a count in the file', () => {
  test('the history is not looked at', () => {
    expect(NumberCountUtil.decisionCount({ ...told('added D5 "Storage"'), decisionCount: 2 })).toBe(2);
    expect(NumberCountUtil.planCommentCount({ ...told('resolved plan comment C6'), planCommentCount: 0 })).toBe(0);
  });

  test('a higher number on the board still wins, since a file can be changed by hand', () => {
    expect(NumberCountUtil.decisionCount(board({ decisionCount: 2, decisions: [{ id: 'D4', title: 'Storage' }] }))).toBe(4);
    expect(NumberCountUtil.decisionCount(board({ decisionCount: 9, decisions: [{ id: 'D4', title: 'Storage' }] }))).toBe(9);
  });
});
