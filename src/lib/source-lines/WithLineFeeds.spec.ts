import { expect, test } from 'bun:test';
import { withLineFeeds } from './WithLineFeeds.ts';

/** Only the line ends may change: a source is User's own text. */

test('turns each Windows line end into a line feed, also between others and at the end', () => {
  expect(withLineFeeds('a\r\n\r\nb\nc\r\n')).toBe('a\n\nb\nc\n');
});

test('leaves a source with line feeds as it is', () => {
  expect(withLineFeeds('interface A {\n\tb: string  \n}')).toBe('interface A {\n\tb: string  \n}');
});
