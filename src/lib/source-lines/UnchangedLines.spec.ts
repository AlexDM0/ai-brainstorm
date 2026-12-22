import { describe, expect, test } from 'bun:test';
import { unchangedLines } from './UnchangedLines.ts';

/** Which lines count as the same line: only in the same model, and paired in the way that revertLines counts on. */

describe('unchangedLines', () => {
  test('pairs no line with one of another model, however alike they are', () => {
    const before = ['interface Run {', '  id', '}', '', 'interface Stage {', '  id', '}'];
    const after = ['interface Run {', '  key', '}', '', 'interface Stage {', '  id', '}', '', 'interface Note {', '  id', '}'];

    expect(unchangedLines(before, after)).toEqual([[0, 0], [2, 2], [3, 3], [4, 4], [5, 5], [6, 6]]);
  });

  test('pairs a line with the first of its kind below the pair before it', () => {
    expect(unchangedLines(['a', 'b', '', 'c', ''], ['a', ''])).toEqual([[0, 0], [2, 1]]);
  });

  test('passes the lines of a whole model that is gone', () => {
    const before = ['interface Old {', '  id', '}', '', 'interface Run {', '  id', '}'];
    const after = ['export interface Run {', '  id', '}'];

    expect(unchangedLines(before, after)).toEqual([[5, 1], [6, 2]]);
  });
});
