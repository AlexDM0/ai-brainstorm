import { expect, test } from 'bun:test';
import type { Sketch } from '../../../shared/board.ts';
import { SketchNameUtil } from './SketchNameUtil.ts';

/** Names may repeat, ids and code names may not; a name without a letter or digit still needs both. */

const named = (name: string, codeName: string): Sketch => ({ id: name, name, codeName, source: '', changes: [], revision: 0, acceptedEditIds: [] });

test('the default name skips one that is in use', () => {
  expect(SketchNameUtil.defaultName([])).toBe('Sketch 1');
  expect(SketchNameUtil.defaultName([named('Sketch 2', 'Sketch2')])).toBe('Sketch 3');
});

test('a second copy is numbered', () => {
  expect(SketchNameUtil.copyName('Loop', [named('Loop', 'Loop'), named('Loop copy', 'LoopCopy')])).toBe('Loop copy 2');
});

test('a code name in use gets a number', () => {
  expect(SketchNameUtil.freeCodeName('Learning loop', [named('Learning loop', 'LearningLoop')])).toBe('LearningLoop2');
});

test('a name of only signs still gets an id and a code name', () => {
  expect(SketchNameUtil.freeId('…', new Set())).toBe('sketch');
  expect(SketchNameUtil.freeCodeName('…', [])).toBe('Sketch');
});
