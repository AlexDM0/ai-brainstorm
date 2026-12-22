import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { Action, Sketch } from '../../shared/board.ts';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import { ScratchBoard } from '../testing/ScratchBoard.ts';

/**
 * The edit a page sends as it closes, while it does not know what became of its earlier requests. In every order in which
 * these and Claude's changes can land, User's last words are in the sketch, and never in the place of Claude's.
 */

const SOURCE = 'interface Lesson {\n  title: string\n}\n\ninterface Goal {\n  text: string\n}';
const TYPED = SOURCE.replace('title: string', 'title: str');
const TYPED_ON = SOURCE.replace('title: string', 'title: string | null');
const MOOD = '\n\ntype Mood = string';

let scratch: ScratchBoard;
let basedOn: number;

beforeEach(() => {
  scratch = new ScratchBoard();
  scratch.owner({ type: 'startModelling' });
  scratch.claude({ type: 'editSketch', sketch: 'sketch-1', source: SOURCE, basedOn: sketch().revision });
  basedOn = sketch().revision;
});

afterEach(() => scratch.remove());

function sketch(id = 'sketch-1'): Sketch {
  const found = scratch.board.sketches.find((candidate) => candidate.id === id);

  if (!found) throw new Error(`There is no sketch ${id}`);

  return found;
}

function edit(source: string, editId: string, follows?: string[]): Action {
  return { type: 'editSketch', sketch: 'sketch-1', source, basedOn, editId, follows };
}

function propose(source: string): void {
  scratch.claude({ type: 'proposeSketchChange', sketch: 'sketch-1', source, basedOn: sketch().revision, result: 'Changed it' });
}

describe('a closing edit', () => {
  test('lands on the edit that it follows', () => {
    scratch.owner(edit(TYPED, 'first'));
    scratch.owner(edit(TYPED_ON, 'closing', ['first']));

    expect(sketch().source).toBe(TYPED_ON);
  });

  test('is one undo step with the edit that it follows', () => {
    scratch.owner(edit(TYPED, 'first'));
    scratch.owner(edit(TYPED_ON, 'closing', ['first']));
    scratch.store.undo();

    expect(sketch().source).toBe(SOURCE);
  });

  test('lands when the edit that it follows never arrived, and refuses that one when it arrives later', () => {
    scratch.owner(edit(TYPED_ON, 'closing', ['first']));

    expect(() => scratch.owner(edit(TYPED, 'first'))).toThrow(BoardActionError);
    expect(sketch().source).toBe(TYPED_ON);
  });

  test('finds the one edit that landed among those without an answer', () => {
    scratch.owner(edit(TYPED, 'first'));
    expect(() => scratch.owner(edit(TYPED_ON, 'second'))).toThrow(BoardActionError);
    scratch.owner(edit(TYPED_ON, 'closing', ['first', 'second']));

    expect(sketch().source).toBe(TYPED_ON);
  });

  test('takes back typing that landed when User deleted it again', () => {
    scratch.owner(edit(TYPED, 'first'));
    scratch.owner(edit(SOURCE, 'closing', ['first']));

    expect(sketch().source).toBe(SOURCE);
  });

  test('keeps what Claude changed after the edit that it follows', () => {
    scratch.owner(edit(TYPED, 'first'));
    propose(TYPED + MOOD);
    scratch.owner(edit(TYPED_ON, 'closing', ['first']));

    expect(sketch()).toMatchObject({ source: TYPED_ON + MOOD, changes: [{ state: 'proposed' }] });
  });

  test('keeps what Claude changed before the edit that it follows, which was refused for that', () => {
    propose(SOURCE + MOOD);
    expect(() => scratch.owner(edit(TYPED, 'first'))).toThrow(BoardActionError);
    scratch.owner(edit(TYPED_ON, 'closing', ['first']));

    expect(sketch().source).toBe(TYPED_ON + MOOD);
  });

  test('is refused when Claude changed the same line', () => {
    scratch.owner(edit(TYPED, 'first'));
    const proposed = TYPED.replace('title: str', 'title: Title');
    propose(proposed);

    expect(() => scratch.owner(edit(TYPED_ON, 'closing', ['first']))).toThrow('read it again');
    expect(sketch().source).toBe(proposed);
  });

  test('does not bring back a proposal that was undone in one request with the edit that it follows', () => {
    propose(SOURCE + MOOD);
    basedOn = sketch().revision;
    scratch.owner(edit(TYPED + MOOD, 'first'), { type: 'undoSketchChange', change: 'M1' });
    scratch.owner(edit(TYPED_ON + MOOD, 'closing', ['first']));

    expect(sketch().source).toBe(TYPED_ON);
  });

  test('follows a rename that landed ahead of it', () => {
    scratch.claude({ type: 'addSketch', name: 'Planning', source: 'type A = Sketch1.Lesson' });
    const readRevision = sketch('planning').revision;
    scratch.owner({ type: 'renameSketch', sketch: 'sketch-1', name: 'Learning' });
    scratch.owner({ type: 'editSketch', sketch: 'planning', source: 'type A = Sketch1.Lesson\ntype B = Sketch1.Goal', basedOn: readRevision, editId: 'closing', follows: [] });

    expect(sketch('planning').source).toBe('type A = Learning.Lesson\ntype B = Learning.Goal');
  });

  test('follows a rename that landed ahead of it when its reference was typed since', () => {
    scratch.claude({ type: 'addSketch', name: 'Planning', source: 'type A = string' });
    const readRevision = sketch('planning').revision;
    scratch.owner({ type: 'renameSketch', sketch: 'sketch-1', name: 'Learning' });
    expect(sketch('planning').revision).toBe(readRevision);
    scratch.owner({ type: 'editSketch', sketch: 'planning', source: 'type A = Sketch1.Lesson', basedOn: readRevision, editId: 'closing', follows: [] });

    expect(sketch('planning').source).toBe('type A = Learning.Lesson');
  });

  test('is refused after a restart, when nobody knows any more what the followed edit held', () => {
    scratch.owner(edit(TYPED, 'first'));
    scratch.reopen();

    expect(() => scratch.owner(edit(TYPED_ON, 'closing', ['first']))).toThrow('read it again');
    expect(sketch().source).toBe(TYPED);
  });
});

test('an edit that names nothing to follow is refused on an older source, as ever', () => {
  scratch.owner(edit(TYPED, 'first'));

  expect(() => scratch.owner(edit(TYPED_ON, 'second'))).toThrow('read it again');
});

test('a list to follow that is no list of texts is refused with the field named', () => {
  const body = { type: 'editSketch', sketch: 'sketch-1', source: TYPED, basedOn };

  expect(() => scratch.send([{ ...body, follows: 'first' }], 'owner')).toThrow('follows');
  expect(() => scratch.send([{ ...body, follows: [1] }], 'owner')).toThrow('follows');
});

describe('Windows line ends', () => {
  const withWindowsLineEnds = (source: string) => source.replaceAll('\n', '\r\n');

  test('become line feeds in a new sketch, an edit and a proposal', () => {
    scratch.claude({ type: 'addSketch', name: 'Planning', source: withWindowsLineEnds(SOURCE) });
    scratch.owner(edit(withWindowsLineEnds(TYPED), 'first'));
    expect([sketch('planning').source, sketch().source]).toEqual([SOURCE, TYPED]);
    propose(withWindowsLineEnds(TYPED + MOOD));

    expect(sketch()).toMatchObject({ source: TYPED + MOOD, changes: [{ added: [{ text: '' }, { text: 'type Mood = string' }], removed: [] }] });
  });

  test('do not keep a proposal from being undone after User typed', () => {
    propose(withWindowsLineEnds(SOURCE.replace('title: string', 'title: Title')));
    basedOn = sketch().revision;
    scratch.owner(edit(`${sketch().source}${MOOD}`.replaceAll('\r', ''), 'typed'));
    scratch.owner({ type: 'undoSketchChange', change: 'M1' });

    expect(sketch().source).toBe(SOURCE + MOOD);
  });

  test('alone are no change', () => {
    expect(() => propose(withWindowsLineEnds(SOURCE))).toThrow('the same');
  });
});
