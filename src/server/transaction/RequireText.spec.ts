import { expect, test } from 'bun:test';
import { requireText } from './RequireText.ts';

/** A request may leave a text out or send it empty; its type is checked before. */

test('gives the text without outer spaces', () => {
  expect(requireText(' Outcomes ', 'label')).toBe('Outcomes');
});

test('refuses what holds no text, by the name of the field', () => {
  for (const value of [undefined, null, '', ' \n']) expect(() => requireText(value, 'label')).toThrow('"label" must be a non-empty text');
});
