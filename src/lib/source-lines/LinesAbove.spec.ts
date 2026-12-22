import { describe, expect, test } from 'bun:test';
import { LinesAbove, START_OF_SOURCE } from './LinesAbove.ts';
import { NestingUtil } from './utils/NestingUtil.ts';
import { SourceLineUtil } from './utils/SourceLineUtil.ts';

/** What a place sees above it: the lines that the change did not touch, and which of them are in the same block. */

const TEXTS = ['interface A {', '  id: string', '  at: {', '    id: string', '  }', '}', '', 'interface B {', '  key: string'];
const OPENS = NestingUtil.nestingOf('{');
const CLOSES = NestingUtil.nestingOf('}');
const REOPENS = NestingUtil.nestingOf('} | {');

function linesAbove(texts: string[], changedPlaces: number[] = []): LinesAbove {
  const lines = SourceLineUtil.toSourceLines(texts).map((line, place) => ({ ...line, changed: changedPlaces.includes(place) }));

  return new LinesAbove(lines, texts.map(NestingUtil.nestingOf));
}

describe('lineAbove', () => {
  test('goes up from the nearest line to the start of the source', () => {
    const above = linesAbove(['a', 'b', 'c']);

    expect([0, 1, 2, 3].map((offset) => above.lineAbove(2, offset))).toEqual(['b', 'a', START_OF_SOURCE, undefined]);
    expect(above.lineAbove(3, 0)).toBe('c');
  });

  test('passes the lines of the change itself', () => {
    const above = linesAbove(['a', 'b', 'c'], [0, 1]);

    expect([0, 1, 2].map((offset) => above.lineAbove(3, offset))).toEqual(['c', START_OF_SOURCE, undefined]);
  });
});

describe('offsetInSameBlock', () => {
  test('passes a block that closed again, and does not look in it', () => {
    expect(linesAbove(TEXTS).offsetInSameBlock(5, '  id: string', NestingUtil.FLAT)).toBe(3);
    expect(linesAbove(TEXTS).offsetInSameBlock(5, '    id: string', NestingUtil.FLAT)).toBeNull();
  });

  test('takes the nearest of equal lines', () => {
    expect(linesAbove(['a', 'a', 'b']).offsetInSameBlock(3, 'a', NestingUtil.FLAT)).toBe(1);
  });

  test('stops at the start of the block, but can find that line itself', () => {
    expect(linesAbove(TEXTS).offsetInSameBlock(9, '  id: string', NestingUtil.FLAT)).toBeNull();
    expect(linesAbove(TEXTS).offsetInSameBlock(9, 'interface B {', NestingUtil.FLAT)).toBe(1);
    expect(linesAbove(TEXTS).offsetInSameBlock(9, '', NestingUtil.FLAT)).toBeNull();
  });

  test('leaves the block as often as the missed lines of the context do', () => {
    expect(linesAbove(TEXTS).offsetInSameBlock(9, '', OPENS)).toBe(2);
    expect(linesAbove(TEXTS).offsetInSameBlock(5, '    id: string', CLOSES)).toBe(1);
  });

  test('knows a block that closed and opened again from one block', () => {
    const above = linesAbove(['a', '} | {', 'b']);

    expect(above.offsetInSameBlock(3, 'a', NestingUtil.FLAT)).toBeNull();
    expect(above.offsetInSameBlock(3, 'a', REOPENS)).toBe(2);
  });

  test('does not take the line at the place itself', () => {
    expect(linesAbove(['a', 'b', 'a']).offsetInSameBlock(2, 'a', NestingUtil.FLAT)).toBe(1);
  });

  test('stops at a bracket that opened, also when the missed lines step out of the block and back', () => {
    expect(linesAbove(['a', '}', '{', 'b']).offsetInSameBlock(4, 'a', REOPENS)).toBeNull();
  });

  test('goes into a closed block below which another line stands when the missed lines close one', () => {
    expect(linesAbove(['{', 'a', '}', 'b']).offsetInSameBlock(4, 'a', CLOSES)).toBe(2);
  });

  test('counts no bracket on a line of the change itself', () => {
    expect(linesAbove(['a', '{', 'b'], [1]).offsetInSameBlock(3, 'a', NestingUtil.FLAT)).toBe(1);
  });

  test('finds the start of the source outside all blocks only', () => {
    expect(linesAbove(TEXTS).offsetInSameBlock(7, START_OF_SOURCE, NestingUtil.FLAT)).toBe(7);
    expect(linesAbove(TEXTS).offsetInSameBlock(9, START_OF_SOURCE, NestingUtil.FLAT)).toBeNull();
    expect(linesAbove(['}', 'a']).offsetInSameBlock(2, START_OF_SOURCE, NestingUtil.FLAT)).toBeNull();
  });
});
