import { describe, expect, test } from 'bun:test';
import { linesWithEdits } from './LinesWithEdits.ts';
import { movedLines, withoutMoves } from './MovedLines.ts';

/** A move is a deletion and an insertion that belong together, so taking it back has to undo both and nothing else. */

const LINES = ['interface Run {', '  id: string', '  key: string', '  text: string', '}', '', '// about Goal', 'interface Goal {', '}'];

describe('movedLines', () => {
  test('finds a line that one edit deletes and another one inserts in the same model', () => {
    const deletion = { start: 1, end: 3, lines: [], modelStart: 0 };
    const insertion = { start: 4, end: 4, lines: ['  at: string', '  key: string'], modelStart: 0 };

    expect(movedLines(LINES, [deletion, insertion])).toEqual([{ text: '  key: string', place: 2, deletion, insertion, lineOfInsertion: 1 }]);
  });

  test('takes a line that comes back in another model for a new one', () => {
    expect(movedLines(LINES, [{ start: 1, end: 2, lines: [], modelStart: 0 }, { start: 8, end: 8, lines: ['  id: string'], modelStart: 7 }])).toEqual([]);
  });

  test('finds the comment of a moved model, not the lines of the model, nor the blank ones', () => {
    const edits = [{ start: 0, end: 0, lines: [...LINES.slice(6), ''], modelStart: null }, { start: 5, end: 9, lines: [], modelStart: null }];

    expect(movedLines(LINES, edits).map(({ place }) => place)).toEqual([6]);
  });

  test('pairs each of two equal lines once', () => {
    const edits = [{ start: 1, end: 2, lines: [], modelStart: 0 }, { start: 4, end: 4, lines: ['  id: string', '  id: string'], modelStart: 0 }];

    expect(movedLines(LINES, edits)).toHaveLength(1);
  });
});

describe('withoutMoves', () => {
  test('leaves the moved line in its place, and applies the rest of both edits', () => {
    const edits = [{ start: 1, end: 4, lines: ['  user: string'], modelStart: 0 }, { start: 4, end: 4, lines: ['  key: string', '  at: string'], modelStart: 0 }];
    const kept = withoutMoves(edits, movedLines(LINES, edits));

    expect(linesWithEdits(LINES, kept, { start: 0, end: 5 })).toEqual(['interface Run {', '  user: string', '  key: string', '  at: string', '}']);
  });

  test('leaves no edit of a line that only moved', () => {
    const edits = [{ start: 1, end: 2, lines: [], modelStart: 0 }, { start: 4, end: 4, lines: ['  id: string'], modelStart: 0 }];

    expect(withoutMoves(edits, movedLines(LINES, edits))).toEqual([]);
  });
});
