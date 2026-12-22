import { expect, test } from 'bun:test';
import { linesWithEdits } from './LinesWithEdits.ts';

/** Edits at one spot are the hard case: their order decides which model a line ends up in. */

const LINES = ['one', 'two', 'three', 'four'];

test('applies only what is given, within the range', () => {
  expect(linesWithEdits(LINES, [{ start: 2, end: 3, lines: [], modelStart: null }, { start: 1, end: 2, lines: ['2'], modelStart: null }], { start: 1, end: 4 })).toEqual(['2', 'four']);
});

test('puts an insertion before a replacement at one spot, and the end of a model before what follows it', () => {
  const edits = [
    { start: 1, end: 2, lines: ['replaced'], modelStart: null },
    { start: 1, end: 1, lines: ['between models'], modelStart: null },
    { start: 1, end: 1, lines: ['in the model'], modelStart: 0 },
  ];

  expect(linesWithEdits(LINES, edits)).toEqual(['one', 'in the model', 'between models', 'replaced', 'three', 'four']);
});
