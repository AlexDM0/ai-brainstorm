import { describe, expect, test } from 'bun:test';
import { matchPosition, matchingNodeIds, searchAmong, steppedSearch } from './Search.ts';
import { exampleBoard, exampleIdea } from './testing/ExampleBoard.ts';

/** Finding steps through balloons, not ideas: one that stands for two matches is one stop. */

const board = exampleBoard({ ideas: [exampleIdea('reuse', { label: 'Reuse rate' }), exampleIdea('retry', { label: 'Retry RATE' }), exampleIdea('cost'), exampleIdea('old', { label: 'Old rate', place: 'parked' })] });

describe('matchingNodeIds', () => {
  test('finds a part of a label in any case, on the graph only', () => {
    expect(matchingNodeIds(' Rate ', board, (idea) => (idea.place === 'board' ? idea.id : null))).toEqual(['reuse', 'retry']);
  });

  test('names a folded cluster once', () => {
    expect(matchingNodeIds('rate', board, () => 'cluster:rates')).toEqual(['cluster:rates']);
  });

  test('finds nothing for blanks', () => {
    expect(matchingNodeIds('  ', board, ({ id }) => id)).toEqual([]);
  });
});

describe('steppedSearch', () => {
  test('goes round at both ends', () => {
    expect(steppedSearch({ query: 'rate', matchIndex: 1 }, 1, 2).matchIndex).toBe(0);
    expect(steppedSearch({ query: 'rate', matchIndex: 0 }, -1, 2).matchIndex).toBe(1);
  });

  test('stays put without matches', () => {
    expect(steppedSearch({ query: 'rate', matchIndex: 0 }, 1, 0).matchIndex).toBe(0);
  });
});

describe('searchAmong', () => {
  const atSecond = { query: 'rate', matchIndex: 1 };

  test('stays at its match when others come and go before it', () => {
    expect(searchAmong(['new', 'reuse', 'retry'], atSecond, ['reuse', 'retry']).matchIndex).toBe(2);
    expect(searchAmong(['retry'], atSecond, ['reuse', 'retry']).matchIndex).toBe(0);
  });

  test('takes the one that is now in its place when its match is gone', () => {
    expect(searchAmong(['reuse', 'error'], atSecond, ['reuse', 'retry', 'error']).matchIndex).toBe(1);
    expect(searchAmong(['reuse'], atSecond, ['reuse', 'retry']).matchIndex).toBe(0);
    expect(searchAmong([], atSecond, ['reuse', 'retry']).matchIndex).toBe(0);
  });
});

describe('matchPosition', () => {
  test('counts from one, and tells of none', () => {
    expect(matchPosition({ query: 'rate', matchIndex: 0 }, 2)).toBe('1 of 2');
    expect(matchPosition({ query: 'rate', matchIndex: 0 }, 0)).toBe('0 of 0');
    expect(matchPosition({ query: '', matchIndex: 0 }, 0)).toBe('');
  });
});
