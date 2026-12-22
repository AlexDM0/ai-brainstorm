import { expect, test } from 'bun:test';
import type { Sketch } from '../../shared/board.ts';
import { SketchSourceHistory } from './SketchSourceHistory.ts';

/** A reader names the revision it read, which may lie between two changes of the sketch or before anything remembered. */

function sketchAt(revision: number, source: string): Sketch {
  return { id: 'planning', name: 'Planning', codeName: 'Planning', source, changes: [], revision, acceptedEditIds: [] };
}

test('a revision between two changes gives the source of the earlier one', () => {
  const history = new SketchSourceHistory();
  history.remember([sketchAt(3, 'three')], 3);
  history.remember([sketchAt(7, 'seven')], 7);

  expect([3, 5, 7, 9].map((revision) => history.sourceAt('planning', revision))).toEqual(['three', 'three', 'seven', 'seven']);
});

test('a revision before anything remembered, or an unknown sketch, gives nothing', () => {
  const history = new SketchSourceHistory();
  history.remember([sketchAt(3, 'three')], 3);

  expect(history.sourceAt('planning', 2)).toBeNull();
  expect(history.sourceAt('other', 3)).toBeNull();
});

test('the code names are those of that revision, without sketches that came later', () => {
  const history = new SketchSourceHistory();
  history.remember([sketchAt(3, '')], 3);
  history.remember([{ ...sketchAt(7, ''), codeName: 'Agenda' }, { ...sketchAt(7, ''), id: 'goals', codeName: 'Goals' }], 7);

  expect([...history.codeNamesAt(5)]).toEqual([['planning', 'Planning']]);
  expect([...history.codeNamesAt(7)]).toEqual([['planning', 'Agenda'], ['goals', 'Goals']]);
});

test('a name is shared only when it changed hands while the sketch stayed as it was read', () => {
  const history = new SketchSourceHistory();
  const loop = { ...sketchAt(1, ''), id: 'loop', codeName: 'Loop' };
  const other = { ...sketchAt(5, ''), id: 'other', codeName: 'Loop' };
  history.remember([sketchAt(3, ''), loop], 3);
  history.remember([sketchAt(3, '')], 4);
  history.remember([sketchAt(3, ''), other], 5);
  history.remember([sketchAt(6, ''), other], 6);

  expect([...history.sharedCodeNamesAt('planning', 3)]).toEqual(['Loop']);
  expect([...history.sharedCodeNamesAt('planning', 4)]).toEqual([]);
  expect([...history.sharedCodeNamesAt('planning', 6)]).toEqual([]);
});
