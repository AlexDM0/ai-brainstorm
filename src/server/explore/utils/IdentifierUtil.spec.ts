import { expect, test } from 'bun:test';
import { IdentifierUtil } from './IdentifierUtil.ts';

/** Labels in any script need an id, and two labels may give the same one. */

test('a slug holds only plain letters and digits, and is never empty', () => {
  expect(IdentifierUtil.slugOf(' Reuse rate (2024)! ')).toBe('reuse-rate-2024');
  expect(IdentifierUtil.slugOf('???')).toBe('idea');
});

test('a taken id gets the first free number', () => {
  expect(IdentifierUtil.freeIdentifier('idea', [])).toBe('idea');
  expect(IdentifierUtil.freeIdentifier('idea', ['idea', 'idea-2', 'idea-4'])).toBe('idea-3');
});
