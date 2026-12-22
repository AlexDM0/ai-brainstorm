import { describe, expect, test } from 'bun:test';
import { withSpacedModels } from './SpacedModels.ts';

/** The blank lines between two models are the merge's to set only where it put the models together; elsewhere someone typed them. */

const RUN = 'interface Run {\n  id: string\n  key: string\n}';
const NOTE = 'interface Note {\n  text: string\n}';
const GOAL = 'interface Goal {\n  aim: string\n}';
const BASE = `${RUN}\n\n${NOTE}\n\n${GOAL}`;

function spaced(mine: string, theirs: string, merged: string): string {
  return withSpacedModels(BASE.split('\n'), [mine.split('\n'), theirs.split('\n')], merged.split('\n')).join('\n');
}

describe('withSpacedModels', () => {
  test.each([['no blank line', '\n'], ['three blank lines', '\n\n\n\n']])('puts one blank line between models that no source has together, instead of %s', (_, between) => {
    expect(spaced(BASE, BASE, `${RUN}${between}${GOAL}`)).toBe(`${RUN}\n\n${GOAL}`);
  });

  test('gives models the blank lines that a source has between them', () => {
    const mine = `${RUN}\n\n\n${GOAL}`;

    expect(spaced(mine, BASE, `${RUN}\n${GOAL}`)).toBe(mine);
  });

  test('leaves the blank lines as they are where the sources differ, also with a comment or a new name', () => {
    const merged = `${RUN}\n\n\n\n${NOTE}`;
    const renamed = merged.replace('interface Run', 'interface Attempt');

    expect(spaced(merged, BASE, merged)).toBe(merged);
    expect(spaced(merged, BASE.replace('interface Run', 'interface Attempt'), renamed)).toBe(renamed);
    expect(spaced(merged, BASE.replace(NOTE, `// typed\n${NOTE}`), merged.replace(NOTE, `// typed\n${NOTE}`))).toBe(merged.replace(NOTE, `// typed\n${NOTE}`));
  });

  test('puts the blank line above the comment of the model below it', () => {
    const goal = `// why\n${GOAL}`;

    expect(spaced(BASE, BASE.replace(GOAL, goal), `${RUN}\n${goal}`)).toBe(`${RUN}\n\n${goal}`);
    expect(spaced(BASE.replace(NOTE, `${NOTE}\n// why`), BASE, `${NOTE}\n// why\n${RUN}`)).toBe(`${NOTE}\n// why\n\n${RUN}`);
  });

  test('puts no blank line between models of one line that were typed without one', () => {
    const mine = `${BASE}\ntype A = 1`;
    const merged = `${BASE}\ntype A = 1\ntype B = 1`;

    expect(spaced(mine, `${BASE}\ntype B = 1`, merged)).toBe(merged);
    expect(spaced(mine, `${BASE}\n\ntype B = 1`, merged)).toBe(`${mine}\n\ntype B = 1`);
  });

  test('leaves the blank lines in a model, between comments and at both ends', () => {
    const merged = `\n\n// one\n\n\n// two\n${RUN.replace('{\n', '{\n\n\n')}\n\n\n`;

    expect(spaced(merged, BASE, merged)).toBe(merged);
  });
});
