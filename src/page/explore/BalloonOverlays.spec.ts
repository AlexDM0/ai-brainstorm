import { expect, test } from 'bun:test';
import { dependentsSentence } from './BalloonOverlays.ts';
import { exampleIdea } from './testing/ExampleBoard.ts';

/** User decides about a cut by this sentence, while Claude can still change what builds on the idea. */

test('tells how many ideas build on it, and which', () => {
  expect(dependentsSentence([exampleIdea('cost')])).toBe('1 idea builds on this: cost.');
  expect(dependentsSentence([exampleIdea('cost'), exampleIdea('time')])).toBe('2 ideas build on this: cost, time.');
});

test('names none when none build on it any more', () => {
  expect(dependentsSentence([])).toBe('No ideas build on this any more.');
});

test('escapes what the ideas are called', () => {
  expect(dependentsSentence([exampleIdea('odd', { label: '<b>' })])).not.toContain('<b>');
});
