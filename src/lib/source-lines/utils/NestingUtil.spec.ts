import { describe, expect, test } from 'bun:test';
import { NestingUtil } from './NestingUtil.ts';

/** Bracket counting per line: quotes and comments do not count, and stepping out of a block shows even when it is entered again. */

describe('NestingUtil', () => {
  test.each([
    ['interface A {', { net: 1, lowest: 0 }],
    ['}', { net: -1, lowest: -1 }],
    ['} | {', { net: 0, lowest: -1 }],
    ['  a: "{" // {', { net: 0, lowest: 0 }],
    ['  a: Map<string, A[]>', { net: 0, lowest: 0 }],
    [String.raw`  quote: "say \"{\""`, { net: 0, lowest: 0 }],
    [String.raw`  quote: 'say \'{\''`, { net: 0, lowest: 0 }],
    [String.raw`  slash: "\\" | {`, { net: 1, lowest: 0 }],
  ])('counts %j', (text, nesting) => {
    expect(NestingUtil.nestingOf(text)).toEqual(nesting);
  });

  test('stacks lines from top to bottom', () => {
    const opening = NestingUtil.nestingOf('{');
    const closing = NestingUtil.nestingOf('}');

    expect(NestingUtil.stack(opening, closing)).toEqual({ net: 0, lowest: 0 });
    expect(NestingUtil.stack(closing, opening)).toEqual({ net: 0, lowest: -1 });
  });
});
