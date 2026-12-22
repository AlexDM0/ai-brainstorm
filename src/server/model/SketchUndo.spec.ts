import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { type Action, type Sketch, normalizeBoard } from '../../shared/board.ts';
import { ScratchBoard } from '../testing/ScratchBoard.ts';
import { sketchUndoStepFor, undoSketchStep } from './SketchUndo.ts';

/**
 * Taking one of User's actions back out of sketches that moved on. The cases are the ones where restoring the old sketch whole
 * would lose something: Claude changed other lines, the same line, a name, or removed the sketch.
 */

function sketch(id: string, source: string, content: Partial<Sketch> = {}): Sketch {
  return { id, name: id, codeName: id, source, changes: [], revision: 1, acceptedEditIds: [], ...content };
}

function transactionOn(sketches: Sketch[]) {
  const board = normalizeBoard({ revision: 3, topic: 'Example topic', modelStarted: true, sketches: structuredClone(sketches) });
  const touched: string[] = [];

  return { board, touched, actor: 'owner' as const, touch: (_kind: 'sketch', id: string) => void touched.push(id), sourceAt: () => null, codeNamesAt: () => new Map<string, string>(), sharedCodeNamesAt: () => new Set<string>() };
}

const lines = (...texts: string[]) => texts.join('\n');

describe('undoSketchStep', () => {
  test('gives the source from before the action when nothing changed since', () => {
    const before = [sketch('Loop', 'one')];
    const after = [sketch('Loop', 'two')];
    const transaction = transactionOn(after);

    expect(undoSketchStep(transaction, sketchUndoStepFor(before, after, ['Loop']))).toEqual([]);
    expect(transaction.board.sketches).toEqual(before);
  });

  test('takes out only the lines of the action when other lines changed since', () => {
    const before = [sketch('Loop', lines('a', 'b', 'c', 'd'))];
    const after = [sketch('Loop', lines('typed', 'b', 'c', 'd'))];
    const transaction = transactionOn([sketch('Loop', lines('typed', 'b', 'c', 'proposed'))]);

    expect(undoSketchStep(transaction, sketchUndoStepFor(before, after, ['Loop']))).toEqual(['Loop']);
    expect(transaction.board.sketches[0]?.source).toBe(lines('a', 'b', 'c', 'proposed'));
  });

  test('leaves a line that changed again since, and then touches nothing', () => {
    const step = sketchUndoStepFor([sketch('Loop', 'a')], [sketch('Loop', 'typed')], ['Loop']);
    const transaction = transactionOn([sketch('Loop', 'proposed')]);

    expect(undoSketchStep(transaction, step)).toEqual(['Loop']);
    expect(transaction.board.sketches[0]?.source).toBe('proposed');
    expect(transaction.touched).toEqual([]);
  });

  describe('of a sketch with models', () => {
    const run = lines('interface Run {', '  id: string', '}');
    const note = lines('interface Note {', '  text: string', '}');
    const noteWithAuthor = lines('interface Note {', '  text: string', '  author: Person', '}');
    const sourceOf = (...models: string[]) => models.join('\n\n');

    test.each([
      ['leaves a model whole that the action added and Claude changed', run, sourceOf(run, note), sourceOf(run, noteWithAuthor), sourceOf(run, noteWithAuthor)],
      ['takes a model out that the action added', run, sourceOf(run, note), sourceOf(noteWithAuthor.replace('Note', 'Goal'), run, note), sourceOf(noteWithAuthor.replace('Note', 'Goal'), run)],
      ['brings no field and no model back when Claude deleted the model', sourceOf(run, noteWithAuthor), sourceOf(run, note), run, run],
    ])('%s', (_, before, after, current, expected) => {
      const transaction = transactionOn([sketch('Loop', current)]);

      expect(undoSketchStep(transaction, sketchUndoStepFor([sketch('Loop', before)], [sketch('Loop', after)], ['Loop']))).toEqual(['Loop']);
      expect(transaction.board.sketches[0]?.source).toBe(expected);
    });

    test('brings no model back that Claude deleted when it gives a reference its old name', () => {
      const planOf = (codeName: string) => sourceOf(`interface Plan {\n  aim: ${codeName}.Aim\n}`, `interface Note {\n  about: ${codeName}.Aim\n}`);
      const before = [sketch('Goal', ''), sketch('Plan', planOf('Goal'))];
      const after = [sketch('Goal', '', { name: 'Target', codeName: 'Target' }), sketch('Plan', planOf('Target'))];
      const [plan = ''] = planOf('Target').split('\n\n');
      const transaction = transactionOn([...after.slice(0, 1), sketch('Plan', plan)]);
      undoSketchStep(transaction, sketchUndoStepFor(before, after, ['Goal', 'Plan']));

      expect(transaction.board.sketches[1]?.source).toBe(plan.replace('Target', 'Goal'));
    });
  });

  test('keeps an added sketch that changed since, and removes one that did not', () => {
    const after = [sketch('Loop', ''), sketch('Plan', '')];
    const transaction = transactionOn([sketch('Loop', 'proposed'), sketch('Plan', '', { revision: 2 })]);

    expect(undoSketchStep(transaction, sketchUndoStepFor([], after, ['Loop', 'Plan']))).toEqual(['Loop']);
    expect(transaction.board.sketches.map((remaining) => remaining.id)).toEqual(['Loop']);
  });

  test('puts a removed sketch back in its place, with a free code name when its own was taken', () => {
    const before = [sketch('First', ''), sketch('Second', 'kept'), sketch('Third', '')];
    const after = [sketch('First', ''), sketch('Third', '')];
    const transaction = transactionOn([...after, sketch('Fourth', '', { codeName: 'Second' })]);
    undoSketchStep(transaction, sketchUndoStepFor(before, after, ['Second']));

    expect(transaction.board.sketches.map((present) => [present.id, present.codeName])).toEqual([
      ['First', 'First'], ['Second', 'Second2'], ['Third', 'Third'], ['Fourth', 'Second'],
    ]);
  });

  test('does not bring back a sketch that Claude removed since', () => {
    const transaction = transactionOn([]);

    expect(undoSketchStep(transaction, sketchUndoStepFor([sketch('Loop', 'a')], [sketch('Loop', 'b')], ['Loop']))).toEqual(['Loop']);
    expect(transaction.board.sketches).toEqual([]);
  });

  test('undoing a rename leaves a reference that was written after it', () => {
    const before = [sketch('Loop', ''), sketch('Plan', 'type A = Loop.Lesson')];
    const after = [sketch('Loop', '', { name: 'Study', codeName: 'Study' }), sketch('Plan', 'type A = Study.Lesson')];
    const transaction = transactionOn([...after, sketch('Later', 'type B = Study.Lesson')]);

    expect(undoSketchStep(transaction, sketchUndoStepFor(before, after, ['Loop', 'Plan']))).toEqual([]);
    expect(transaction.board.sketches.map((present) => present.source)).toEqual(['', 'type A = Loop.Lesson', 'type B = Study.Lesson']);
    expect(transaction.board.sketches[0]).toMatchObject({ name: 'Loop', codeName: 'Loop' });
  });

  test('an older step restores references under the code name of today', () => {
    const before = [sketch('Loop', ''), sketch('Plan', 'type A = Loop.Lesson')];
    const after = [sketch('Loop', ''), sketch('Plan', '')];
    const renamed = [sketch('Loop', '', { codeName: 'Study' }), sketch('Plan', '')];
    const step = sketchUndoStepFor(before, after, ['Plan']);
    const transaction = transactionOn(renamed);
    undoSketchStep(transaction, step);

    expect(transaction.board.sketches[1]?.source).toBe('type A = Study.Lesson');
  });
});

describe('undoing a request in which a name changed hands', () => {
  let scratch: ScratchBoard;

  beforeEach(() => {
    scratch = new ScratchBoard();
    scratch.claude({ type: 'startModelling' }, { type: 'addSketch', name: 'Lesson', source: 'interface Page {\n  text: string\n}' });
    scratch.claude({ type: 'addSketch', name: 'Goal' }, { type: 'addSketch', name: 'Planning', source: 'type A = Lesson.Page\ntype B = Goal.Aim' });
  });

  afterEach(() => scratch.remove());

  const contents = () => scratch.board.sketches.map(({ id, name, codeName, source }) => ({ id, name, codeName, source }));

  function expectUndoOf(...actions: Action[]): void {
    const before = contents();
    scratch.owner(...actions);
    expect(contents()).not.toEqual(before);

    expect(scratch.store.undo()).toMatchObject({ undone: true, keptIn: [] });
    expect(contents()).toEqual(before);
  }

  test('gives a renamed sketch its code name back from the sketch that was added with it', () => {
    expectUndoOf({ type: 'renameSketch', sketch: 'lesson', name: 'Course' }, { type: 'addSketch', name: 'Lesson' });
  });

  test('gives each sketch its code name back when one took over that of the other', () => {
    expectUndoOf({ type: 'renameSketch', sketch: 'lesson', name: 'Course' }, { type: 'renameSketch', sketch: 'goal', name: 'Lesson' });
  });

  test('gives a removed sketch its code name back from the sketch that took it over', () => {
    expectUndoOf({ type: 'removeSketch', sketch: 'goal' }, { type: 'renameSketch', sketch: 'lesson', name: 'Goal' });
  });

  test('gives a model its name back when a new one with that name was added', () => {
    const basedOn = scratch.board.sketches.find(({ id }) => id === 'lesson')?.revision ?? 0;

    expectUndoOf({ type: 'editSketch', sketch: 'lesson', source: 'interface Leaf {\n  text: string\n}\n\ninterface Page {\n  number: number\n}', basedOn });
  });

  test('leaves the new code name when Claude has worked in the sketch that took the old one', () => {
    scratch.owner({ type: 'renameSketch', sketch: 'lesson', name: 'Course' }, { type: 'addSketch', name: 'Lesson' });
    const added = scratch.board.sketches.at(-1);
    scratch.claude({ type: 'proposeSketchChange', sketch: added?.id ?? '', source: 'type C = 1', basedOn: added?.revision ?? 0, result: 'Added C' });

    expect(scratch.store.undo().keptIn).toEqual(['Lesson']);
    expect(contents().map(({ id, codeName }) => [id, codeName])).toEqual([
      ['sketch-1', 'Sketch1'], ['lesson', 'Course'], ['goal', 'Goal'], ['planning', 'Planning'], ['lesson-2', 'Lesson'],
    ]);
    expect(contents()[3]?.source).toBe('type A = Course.Page\ntype B = Goal.Aim');
  });
});
