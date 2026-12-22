import { describe, expect, test } from 'bun:test';
import { parseSketch } from '../../lib/model-language/ModelLanguageInterface.ts';
import { changedLines } from '../../lib/source-lines/SourceLinesInterface.ts';
import type { SketchChange } from '../../shared/board.ts';
import { changedSides } from './ChangedSides.ts';

/** A line that stays can get another parent, or be taken for its equal in another object; the recorded lines do not show that. */

const BEFORE = 'interface Run {\n  source: {\n    kind: string\n    name: string\n  }\n}';
const AFTER = 'interface Run {\n  origin: {\n    name: string\n    link: string\n  }\n}';

function changeBetween(before: string, after: string): SketchChange {
  return { id: 'M1', said: null, about: null, state: 'proposed', result: 'Changes it', ...changedLines(before, after) };
}

describe('changedSides', () => {
  test('counts a line that stays in a replaced object as changed on both sides', () => {
    const { removed, added } = changedSides(changeBetween(BEFORE, AFTER), AFTER, parseSketch(AFTER));

    expect(removed.lines.join('\n')).toBe(BEFORE);
    expect([...removed.changedLines]).toEqual([1, 2, 3, 4]);
    expect([...added.changedLines]).toEqual([1, 2, 3, 4]);
  });

  test('reads only the recorded lines when they hold whole blocks', () => {
    const after = `${AFTER}\n\ninterface Stage {\n  id: string\n}`;
    const { added } = changedSides(changeBetween(AFTER, after), after, parseSketch(after));

    expect(added.lines).not.toContain('  origin: {');
  });

  test('shows the old name of a model when a field got another parent too', () => {
    const { removed } = changedSides(changeBetween(BEFORE, AFTER.replace('Run', 'Attempt')), AFTER.replace('Run', 'Attempt'), parseSketch(AFTER.replace('Run', 'Attempt')));

    expect(removed.lines.join('\n')).toBe(BEFORE);
  });

  test('falls back on the recorded lines when the source was edited since', () => {
    const edited = AFTER.replace('link', 'address');
    const { added } = changedSides(changeBetween(BEFORE, AFTER), edited, parseSketch(edited));

    expect([...added.changedLines].map((line) => added.lines[line])).toEqual(['  origin: {', '    link: string']);
  });
});
