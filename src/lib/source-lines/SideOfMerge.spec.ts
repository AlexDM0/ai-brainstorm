import { describe, expect, test } from 'bun:test';
import type { LineEdit } from './@types/LineEditTypes.ts';
import { modelBlocks } from './ModelBlocks.ts';
import { SideOfMerge } from './SideOfMerge.ts';

/** What one side did with whole models: deleted, moved or left in place, and how such a deletion is taken back for one of them. */

const RUN = ['interface Run {', '  id: string', '}'];
const NOTE = ['// what User writes', 'interface Note {', '  text: string', '}'];
const GOAL = ['interface Goal {', '  aim: string', '}'];
const BASE = [...RUN, '', ...NOTE, '', ...GOAL];
const MODELS = modelBlocks(BASE);
const run = { name: 'Run', start: 0, end: 3, isClosed: true };
const note = { name: 'Note', start: 5, end: 8, isClosed: true };
const goal = { name: 'Goal', start: 9, end: 12, isClosed: true };

function sideWith(other: string[]): SideOfMerge {
  return new SideOfMerge(BASE, other, ({ beforeStart, beforeEnd, afterStart, afterEnd, isModel }) => {
    const lines = other.slice(afterStart, afterEnd);

    return BASE.slice(beforeStart, beforeEnd).join('\n') === lines.join('\n') ? [] : [{ start: beforeStart, end: beforeEnd, lines, modelStart: isModel ? beforeStart : null }];
  });
}

function applied(edits: readonly LineEdit[]): string[] {
  const lines = [...BASE];

  for (const { start, end, lines: newLines } of [...edits].sort((a, b) => b.start - a.start || b.end - a.end)) lines.splice(start, end - start, ...newLines);

  return lines;
}

describe('SideOfMerge', () => {
  test('tells a deleted model from one that is in place', () => {
    const side = sideWith([...RUN, '', ...GOAL]);

    expect(MODELS.map((model) => side.hasInPlace(model))).toEqual([true, false, true]);
    expect(side.linesOf(note)).toBeNull();
    expect(side.linesOf(goal)).toEqual(GOAL);
  });

  test('keeps one of two deleted models, with its comment and one blank line', () => {
    const side = sideWith(RUN);
    side.keepInPlace(note, MODELS);

    expect(applied(side.edits)).toEqual([...RUN, '', ...NOTE]);
  });

  test('cuts a deletion at the models in it', () => {
    const side = sideWith(RUN);
    side.cutDeletions(MODELS);

    expect(side.edits.map(({ start, end }) => BASE.slice(start, end))).toEqual([['', '// what User writes'], NOTE.slice(1), [''], GOAL]);
  });

  test('finds a moved model at its new place, and can change it or take it out there', () => {
    const moved = [...GOAL, '', ...RUN];
    const side = sideWith([...moved.slice(0, 1), '  why: string', ...moved.slice(1)]);
    const movedModel = side.hasInPlace(run) ? goal : run;
    side.replaceMoved(movedModel, ['type Instead = string']);

    expect(applied(side.edits)).toContain('type Instead = string');
    side.replaceMoved(movedModel, null);
    expect(side.linesOf(movedModel)).toBeNull();
  });

  test('tells the lines of a model with a bracket too many', () => {
    const key = '  key: string}';
    const side = new SideOfMerge(BASE, [...BASE.slice(0, 2), key, ...BASE.slice(2)], () => [{ start: 2, end: 2, lines: [key], modelStart: null }]);

    expect(side.linesOf(run)).toEqual([...RUN.slice(0, 2), key, ...RUN.slice(2)]);
  });

  test('drops only the edits in the model', () => {
    const side = sideWith([...RUN.slice(0, 2), '  key: string', '}', '', ...NOTE, '', ...GOAL.slice(0, 1), '}']);
    side.dropEditsIn(run);

    expect([side.editsIn(run).length, side.editsIn(goal).length]).toEqual([0, 1]);
  });
});
