import { describe, expect, test } from 'bun:test';
import { ideasHeldIn } from './HoldingLists.ts';
import { exampleBoard, exampleIdea } from './testing/ExampleBoard.ts';

/** A list grows at its end, so that a row stays where User saw it. */

describe('ideasHeldIn', () => {
  test('takes one place, the last changed at the end', () => {
    const ideas = [exampleIdea('late', { place: 'parked', revision: 9 }), exampleIdea('other', { place: 'outOfScope' }), exampleIdea('early', { place: 'parked', revision: 2 })];

    expect(ideasHeldIn('parked', exampleBoard({ ideas })).map(({ id }) => id)).toEqual(['early', 'late']);
  });
});
