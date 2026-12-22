import { describe, expect, test } from 'bun:test';
import { type Action, type Author, type Board, normalizeBoard } from '../../shared/board.ts';
import type { SketchRefusal, SketchTransaction } from './@types/SketchActionTypes.ts';
import { applySketchAction, isSketchAction } from './SketchActions.ts';
import { SketchRefusedError } from './SketchRefusedError.ts';

/**
 * What each action does to the board, and which requests it refuses. Request bodies are JSON from outside, so each field is
 * also tried with a wrong type and left out.
 */

const LESSON_SOURCE = 'interface Lesson {\n  title: string\n}';
const LESSON_SOURCE_WITH_BODY = 'interface Lesson {\n  title: string\n  body: string\n}';

function boardWithSketch(): Board {
  return normalizeBoard({
    revision:     7,
    topic:        'Example topic',
    modelStarted: true,
    sketches:     [{ id: 'learning-loop', name: 'Learning loop', codeName: 'LearningLoop', source: LESSON_SOURCE, changes: [], revision: 5, acceptedEditIds: [] }],
  });
}

function transactionOn(board: Board, actor: Author = 'claude') {
  const touched: string[] = [];

  return { board, actor, touched, touch: (_kind: 'sketch', id: string) => void touched.push(id), sourceAt: () => null, codeNamesAt: () => new Map<string, string>(), sharedCodeNamesAt: () => new Set<string>(), rememberEdit: () => {}, acceptedEdit: () => null, editIsReplaced: () => false };
}

interface RequestBody {
  type:     string;
  sketch?:  unknown;
  name?:    unknown;
  source?:  unknown;
  basedOn?: unknown;
  said?:    unknown;
  about?:   unknown;
  result?:  unknown;
  change?:  unknown;
}

/** Parses the action from JSON, the way a request brings it in, so a malformed one can be tried. */
function run(transaction: SketchTransaction, body: RequestBody) {
  const action: Action = JSON.parse(JSON.stringify(body));

  if (!isSketchAction(action)) throw new Error(`${action.type} is not a sketch action`);

  return applySketchAction(transaction, action);
}

function refusalOf(board: Board, body: RequestBody): SketchRefusal | null {
  try {
    run(transactionOn(board), body);
  } catch (error) {
    if (error instanceof SketchRefusedError) return error.refusal;

    throw error;
  }

  return null;
}

const edit = { type: 'editSketch', sketch: 'learning-loop', source: 'type A = string', basedOn: 5 };
const say = { type: 'sayAboutSketch', sketch: 'learning-loop', said: 'A lesson has a body' };

const propose = {
  type: 'proposeSketchChange', sketch: 'learning-loop', source: LESSON_SOURCE_WITH_BODY, basedOn: 5, result: 'Gave Lesson a body',
};

describe('starting the step', () => {
  test('User asking for the step adds an empty sketch and asks Claude to model', () => {
    const board = normalizeBoard({ revision: 0, topic: 'Example topic' });

    expect(run(transactionOn(board, 'owner'), { type: 'startModelling' })).toEqual({ kind: 'modellingRequested' });
    expect(board).toMatchObject({ modelStarted: true, phase: 'model', sketches: [{ name: 'Sketch 1', codeName: 'Sketch1', source: '' }] });
  });

  test('Claude starting the step is an ordinary change', () => {
    expect(run(transactionOn(normalizeBoard({ revision: 0, topic: 'Example topic' })), { type: 'startModelling' })).toEqual({ kind: 'modellingStarted' });
  });

  test('asking again only returns to the step', () => {
    const board = boardWithSketch();

    expect(run(transactionOn(board, 'owner'), { type: 'startModelling' })).toEqual({ kind: 'modellingReopened' });
    expect(board.sketches).toHaveLength(1);
  });

  test('every other action is refused before the step has started', () => {
    expect(refusalOf(normalizeBoard({ revision: 0, topic: 'Example topic' }), { type: 'addSketch' })).toEqual({ reason: 'modellingNotStarted' });
  });
});

describe('adding, renaming and removing', () => {
  test('a second sketch with the same name gets its own id and code name', () => {
    const board = boardWithSketch();
    run(transactionOn(board), { type: 'addSketch', name: 'Learning loop' });

    expect(board.sketches[1]).toMatchObject({ id: 'learning-loop-2', codeName: 'LearningLoop2' });
  });

  test('the id of a removed sketch is not given out again', () => {
    const board = { ...boardWithSketch(), sketches: [], removals: [{ kind: 'sketch' as const, id: 'learning-loop', revision: 6 }] };
    run(transactionOn(board), { type: 'addSketch', name: 'Learning loop' });

    expect(board.sketches).toMatchObject([{ id: 'learning-loop-2' }]);
  });

  test('a rename rewrites the references in other sketches and touches only those', () => {
    const board = boardWithSketch();
    run(transactionOn(board), { type: 'addSketch', name: 'Planning', source: 'type Next = LearningLoop.Lesson' });
    run(transactionOn(board), { type: 'addSketch', name: 'Unrelated', source: 'type Note = "LearningLoop.Lesson"' });
    const transaction = transactionOn(board);
    run(transaction, { type: 'renameSketch', sketch: 'Learning loop', name: 'Study loop' });

    expect(board.sketches.map((sketch) => sketch.source)).toEqual([LESSON_SOURCE, 'type Next = StudyLoop.Lesson', 'type Note = "LearningLoop.Lesson"']);
    expect(transaction.touched).toEqual(['learning-loop', 'planning']);
  });

  test('a rename that would take the code name of another sketch keeps the old one', () => {
    const board = boardWithSketch();
    run(transactionOn(board), { type: 'addSketch', name: 'Planning' });

    expect(run(transactionOn(board), { type: 'renameSketch', sketch: 'planning', name: 'learning loop' })).toMatchObject({ codeNameIsKept: true });
    expect(board.sketches[1]).toMatchObject({ name: 'learning loop', codeName: 'Planning' });
  });

  test('a duplicate copies the source and none of the changes', () => {
    const board = boardWithSketch();
    run(transactionOn(board), say);
    run(transactionOn(board), { type: 'duplicateSketch', sketch: 'learning-loop' });

    expect(board.sketches[1]).toMatchObject({ name: 'Learning loop copy', source: LESSON_SOURCE, changes: [] });
  });

  test('a removed sketch is gone', () => {
    const board = boardWithSketch();
    run(transactionOn(board), { type: 'removeSketch', sketch: 'LEARNING LOOP' });

    expect(board.sketches).toEqual([]);
  });
});

describe('saying and proposing', () => {
  test('something said waits for Claude and keeps the selected model', () => {
    const board = boardWithSketch();
    run(transactionOn(board, 'owner'), { ...say, about: 'Lesson' });

    expect(board.sketches[0]?.changes).toMatchObject([{ id: 'M1', said: say.said, about: 'Lesson', state: 'waiting', result: null }]);
  });

  test('a proposal answers what was said and records the lines it added', () => {
    const board = boardWithSketch();
    run(transactionOn(board), say);
    run(transactionOn(board), { ...propose, change: 'm1' });

    expect(board.sketches[0]).toMatchObject({
      source:  LESSON_SOURCE_WITH_BODY,
      changes: [{ id: 'M1', said: say.said, state: 'proposed', result: propose.result, added: [{ text: '  body: string' }], removed: [] }],
    });
  });

  test('a proposal from the chat is a change without words of User', () => {
    const board = boardWithSketch();
    run(transactionOn(board), propose);

    expect(board.sketches[0]?.changes).toMatchObject([{ id: 'M1', said: null, state: 'proposed' }]);
  });

  test('undoing a proposal takes its lines out and leaves later typing', () => {
    const board = boardWithSketch();
    run(transactionOn(board), propose);
    run(transactionOn(board), { ...edit, source: `${LESSON_SOURCE_WITH_BODY}\ntype Mood = string` });
    run(transactionOn(board), { type: 'undoSketchChange', change: 'M1' });

    expect(board.sketches[0]).toMatchObject({ source: `${LESSON_SOURCE}\ntype Mood = string`, changes: [{ state: 'undone' }] });
  });

  test('keeping a proposal leaves the source and settles the change', () => {
    const board = boardWithSketch();
    run(transactionOn(board), propose);
    run(transactionOn(board), { type: 'keepSketchChange', change: 'M1' });

    expect(board.sketches[0]).toMatchObject({ source: LESSON_SOURCE_WITH_BODY, changes: [{ state: 'kept' }] });
    expect(refusalOf(board, { type: 'undoSketchChange', change: 'M1' })).toEqual({ reason: 'changeNotProposed', change: 'M1' });
  });
});

describe('refusals', () => {
  const refusedRequests: [string, RequestBody, SketchRefusal['reason']][] = [
    ['a sketch that does not exist', { ...edit, sketch: 'other' }, 'sketchUnknown'],
    ['no sketch', { ...edit, sketch: undefined }, 'textMissing'],
    ['a source that is a number', { ...edit, source: 5 }, 'textMissing'],
    ['no source', { ...edit, source: undefined }, 'textMissing'],
    ['no basedOn', { ...edit, basedOn: undefined }, 'revisionInvalid'],
    ['a basedOn that is a text', { ...edit, basedOn: '5' }, 'revisionInvalid'],
    ['a basedOn past the board', { ...edit, basedOn: 8 }, 'revisionInvalid'],
    ['a basedOn older than the sketch', { ...edit, basedOn: 4 }, 'revisionStale'],
    ['a proposal on a source that is no longer remembered', { ...propose, basedOn: 4 }, 'revisionStale'],
    ['a proposal without a result', { ...propose, result: ' ' }, 'textEmpty'],
    ['a proposal that changes nothing', { ...propose, source: LESSON_SOURCE }, 'nothingChanged'],
    ['a proposal for an unknown change', { ...propose, change: 'M9' }, 'changeUnknown'],
    ['empty words', { ...say, said: '' }, 'textEmpty'],
    ['a selected model that is a list', { ...say, about: ['Lesson'] }, 'textMissing'],
    ['a new sketch with a number for a name', { type: 'addSketch', name: 4 }, 'textMissing'],
    ['a new sketch with null for a source', { type: 'addSketch', source: null }, 'textMissing'],
    ['a rename to nothing', { type: 'renameSketch', sketch: 'learning-loop', name: '' }, 'textEmpty'],
    ['keeping an unknown change', { type: 'keepSketchChange', change: 'M9' }, 'changeUnknown'],
    ['undoing without a change', { type: 'undoSketchChange' }, 'textMissing'],
  ];

  test.each(refusedRequests)('refuses %s', (_case, body, reason) => {
    expect(refusalOf(boardWithSketch(), body)?.reason).toBe(reason);
  });

  test('refuses to keep or answer a change in the wrong state or sketch', () => {
    const board = boardWithSketch();
    run(transactionOn(board), say);
    run(transactionOn(board), { type: 'addSketch', name: 'Planning' });

    expect(refusalOf(board, { type: 'keepSketchChange', change: 'M1' })?.reason).toBe('changeNotProposed');
    expect(refusalOf(board, { ...propose, sketch: 'planning', change: 'M1' })?.reason).toBe('changeInOtherSketch');
    run(transactionOn(board), { ...propose, change: 'M1' });
    expect(refusalOf(board, { ...propose, source: '', change: 'M1' })?.reason).toBe('changeNotWaiting');
  });

  test('refuses a name that two sketches share, and names their ids', () => {
    const board = boardWithSketch();
    run(transactionOn(board), { type: 'addSketch', name: 'Learning loop' });

    expect(refusalOf(board, { type: 'removeSketch', sketch: 'Learning loop' })).toEqual({
      reason: 'sketchAmbiguous', reference: 'Learning loop', ids: ['learning-loop', 'learning-loop-2'],
    });
  });
});
