import { describe, expect, test } from 'bun:test';
import { SourceLineUtil } from './SourceLineUtil.ts';

/** Recognising lines that changed together: they have the very same lines above them. */

describe('SourceLineUtil', () => {
  test('sees the same context only when all its lines are equal', () => {
    expect(SourceLineUtil.hasSameContext({ text: 'x', before: ['a'] }, { text: 'y', before: ['a'] })).toBe(true);
    expect(SourceLineUtil.hasSameContext({ text: 'x', before: ['a'] }, { text: 'y', before: ['a', 'a'] })).toBe(false);
    expect(SourceLineUtil.hasSameContext({ text: 'x', before: [] }, undefined)).toBe(false);
  });
});
