import { describe, expect, test } from 'bun:test';
import { planCommentPlaces } from './PlanCommentPlaces.ts';

/** Claude rewrites the plan under a comment. At the wrong block a comment says something else, so it goes by its text and never by its place alone. */

const EXCERPT_CHARACTERS_KEPT = 160;

function placeOf(excerpt: string, blockIndex: number, blockTexts: string[]): number | null | undefined {
  return planCommentPlaces([{ id: 'C1', excerpt, blockIndex, text: 'Too high', revision: 1 }], blockTexts)[0]?.blockIndex;
}

describe('planCommentPlaces', () => {
  test('follows the commented block when the plan grows or shrinks above it', () => {
    expect(placeOf('Costs', 1, ['Goal', 'Costs'])).toBe(1);
    expect(placeOf('Costs', 1, ['Goal', 'Scope', 'Users', 'Costs'])).toBe(3);
    expect(placeOf('Costs', 3, ['Costs', 'Users'])).toBe(0);
  });

  test('has no place when the commented text is gone', () => {
    expect(placeOf('Costs', 1, ['Goal', 'Scope'])).toBeNull();
    expect(placeOf('Costs', 1, [])).toBeNull();
  });

  test('takes the nearest of two blocks with the same text', () => {
    expect(placeOf('Costs', 4, ['Costs', 'Goal', 'Scope', 'Costs'])).toBe(3);
  });

  test('finds the text in a block that Claude added words to, or merged it into', () => {
    expect(placeOf('Costs stay low.', 0, ['Goal', 'Costs stay low. We measure them.'])).toBe(1);
    expect(placeOf('Costs stay low.', 0, ['Goal', 'We measure them. Costs stay low.'])).toBe(1);
  });

  test('prefers the block that is the text over one that begins with it, and that one over one that only holds it', () => {
    expect(placeOf('Costs', 0, ['The Costs', 'Costs of today', 'Costs'])).toBe(2);
    expect(placeOf('Costs', 0, ['The Costs', 'Costs of today'])).toBe(1);
  });

  test('does not take a part of a word for the text', () => {
    expect(placeOf('Cost', 0, ['Costs are high', 'A Costly plan'])).toBeNull();
    expect(placeOf('Cost', 0, ['Costly, but the Cost is fair'])).toBe(0);
  });

  test('finds an excerpt that was cut off halfway a word', () => {
    const text = 'measure '.repeat(30);
    const excerpt = text.slice(0, EXCERPT_CHARACTERS_KEPT - 3).padEnd(EXCERPT_CHARACTERS_KEPT, 'xyz');

    expect(placeOf(excerpt, 0, ['Goal', `${excerpt}abc and on`])).toBe(1);
    expect(placeOf(excerpt, 0, ['Goal', `First this: ${excerpt}abc and on`])).toBe(1);
  });

  test('sees through lines that are wrapped in another place', () => {
    expect(placeOf('Costs stay\nlow', 0, ['Goal', 'Costs stay low'])).toBe(1);
  });
});
