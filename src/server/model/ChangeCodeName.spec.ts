import { expect, test } from 'bun:test';
import { type Sketch, normalizeBoard } from '../../shared/board.ts';
import { changeCodeName } from './ChangeCodeName.ts';

/** A new code name has to reach the recorded lines of a change too: a proposal is undone by finding those lines again. */

const loop: Sketch = { id: 'loop', name: 'Loop', codeName: 'Loop', source: '', changes: [], revision: 1, acceptedEditIds: [] };

const plan: Sketch = {
  id:              'plan',
  name:            'Plan',
  codeName:        'Plan',
  source:          'type A = Loop.Lesson',
  revision:        1,
  acceptedEditIds: [],
  changes:         [{ id: 'M1', said: null, about: null, state: 'proposed', result: 'Added A', added: [{ text: 'type A = Loop.Lesson', before: ['type B = Loop.Goal'] }], removed: [] }],
};

test('a new code name is carried into sources and recorded changes', () => {
  const board = normalizeBoard({ revision: 1, topic: 'Example topic', sketches: structuredClone([loop, plan]) });
  const [renamed] = board.sketches;

  if (renamed) changeCodeName({ board, actor: 'claude', touch: () => {}, sourceAt: () => null, codeNamesAt: () => new Map(), sharedCodeNamesAt: () => new Set<string>(), rememberEdit: () => {}, acceptedEdit: () => null, editIsReplaced: () => false }, renamed, 'Study');

  expect(board.sketches[0]?.codeName).toBe('Study');
  expect(board.sketches[1]).toMatchObject({
    source: 'type A = Study.Lesson', changes: [{ added: [{ text: 'type A = Study.Lesson', before: ['type B = Study.Goal'] }] }],
  });
});
