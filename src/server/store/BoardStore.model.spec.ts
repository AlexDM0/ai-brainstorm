import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Sketch } from '../../shared/board.ts';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import { BoardStore } from './BoardStore.ts';

/**
 * The Model step through the store, on a scratch board file: requests that land whole or not at all, typing that merges, undo
 * that spares Claude's work, and files from before the step existed.
 */

const SCRATCH_ROOT = resolve(import.meta.dir, '../../../.claude/.evidence/scratch');
const SOURCE = 'interface Lesson {\n  title: string\n}\n\ninterface Goal {\n  text: string\n}';

let scratchFolder: string;
let store: BoardStore;

const boardFile = () => join(scratchFolder, 'board.json');

function sketch(position = 0): Sketch {
  const found = store.current().sketches[position];

  if (!found) throw new Error(`There is no sketch at position ${position}`);

  return found;
}

function type(source: string): void {
  store.apply([{ type: 'editSketch', sketch: sketch().id, source, basedOn: sketch().revision }], 'owner');
}

function propose(source: string, change?: string): void {
  store.apply([{ type: 'proposeSketchChange', sketch: sketch().id, source, basedOn: sketch().revision, result: 'Changed it', change }], 'claude');
}

beforeEach(() => {
  mkdirSync(SCRATCH_ROOT, { recursive: true });
  scratchFolder = mkdtempSync(join(SCRATCH_ROOT, 'board-store-'));
  store = new BoardStore(boardFile(), 'Example topic');
  store.apply([{ type: 'startModelling' }], 'owner');
  store.apply([{ type: 'editSketch', sketch: 'Sketch 1', source: SOURCE, basedOn: sketch().revision }], 'claude');
});

afterEach(() => rmSync(scratchFolder, { recursive: true, force: true }));

describe('requests', () => {
  test('a list with one refused action changes nothing', () => {
    const before = structuredClone(store.current());

    expect(() => store.apply([{ type: 'addSketch' }, { type: 'renameSketch', sketch: 'Sketch 1', name: '' }], 'owner')).toThrow(BoardActionError);
    expect(store.current()).toEqual(before);
  });

  test('one request can edit a sketch twice from the same revision', () => {
    const basedOn = sketch().revision;

    store.apply([
      { type: 'editSketch', sketch: 'sketch-1', source: 'type A = 1', basedOn },
      { type: 'sayAboutSketch', sketch: 'sketch-1', said: 'Add B' },
      { type: 'editSketch', sketch: 'sketch-1', source: 'type A = 2', basedOn },
    ], 'owner');

    expect(sketch()).toMatchObject({ source: 'type A = 2', changes: [{ id: 'M1' }] });
  });

  test('a rename elsewhere makes an older revision stale, and the changes since then bring the current one', () => {
    store.apply([{ type: 'addSketch', name: 'Planning', source: 'type A = Sketch1.Lesson' }], 'owner');
    const readRevision = store.current().revision;
    store.apply([{ type: 'renameSketch', sketch: 'sketch-1', name: 'Learning loop' }], 'claude');

    expect(() => store.apply([{ type: 'editSketch', sketch: 'planning', source: '', basedOn: readRevision }], 'owner')).toThrow('read it again');
    const reread = store.changesSince(readRevision).sketches.find((candidate) => candidate.id === 'planning');
    expect(reread?.source).toBe('type A = LearningLoop.Lesson');
    store.apply([{ type: 'editSketch', sketch: 'planning', source: 'type B = 1', basedOn: reread?.revision ?? 0 }], 'owner');
    expect(sketch(1).source).toBe('type B = 1');
  });

  test('what User asks for is a request, what Claude does is a change', () => {
    store.apply([{ type: 'sayAboutSketch', sketch: 'sketch-1', said: 'Add a mood' }], 'owner');
    propose(`${SOURCE}\ntype Mood = string`, 'M1');

    expect(store.current().history.slice(-2).map((entry) => entry.kind)).toEqual(['request', 'change']);
  });

  test('the Model phase opens only once the step has started', () => {
    const unstarted = new BoardStore(join(scratchFolder, 'unstarted.json'), 'Example topic');

    expect(() => unstarted.apply([{ type: 'setPhase', phase: 'model' }], 'owner')).toThrow('has not started');
    store.apply([{ type: 'setPhase', phase: 'explore' }, { type: 'setPhase', phase: 'model' }], 'owner');
    expect(store.current().phase).toBe('model');
  });

  test('the request for the decision list names the open points', () => {
    store.apply([{ type: 'requestDecisionList', openPoints: ['Learning loop · Lesson.keepFor'] }], 'owner');

    expect(store.current().history.at(-1)).toMatchObject({
      kind: 'request', summary: 'asked Claude to draft the decision list, with the open points of the sketches: Learning loop · Lesson.keepFor',
    });
    expect(() => store.apply([{ type: 'requestDecisionList', openPoints: [''] }], 'owner')).toThrow(BoardActionError);
  });
});

describe('typing', () => {
  test('consecutive edits are one history entry and one undo step', () => {
    const entriesBefore = store.current().history.length;
    type(`${SOURCE}\nt`);
    type(`${SOURCE}\nty`);
    type(`${SOURCE}\ntype`);

    expect(store.current().history).toHaveLength(entriesBefore + 1);
    store.undo();
    expect(sketch().source).toBe(SOURCE);
    expect(store.canUndo()).toBe(false);
  });

  test('a reader that saw the start of the typing still hears of the rest', () => {
    type('t');
    const seen = store.current().revision;
    type('ty');

    expect(store.changesSince(seen)).toMatchObject({ history: [{ summary: 'edited the sketch "Sketch 1"' }], sketches: [{ source: 'ty' }] });
  });

  test('anything in between ends the typing', () => {
    type('one');
    propose('one\ntwo');
    type('one\ntwo\nthree');
    store.undo();

    expect(sketch().source).toBe('one\ntwo');
  });

  test('typing after an undo is a new step', () => {
    type('one');
    store.undo();
    type('two');
    store.undo();

    expect(sketch().source).toBe(SOURCE);
  });

  test('typing in another sketch is a new step', () => {
    store.apply([{ type: 'addSketch', name: 'Planning' }], 'claude');
    type('one');
    store.apply([{ type: 'editSketch', sketch: 'planning', source: 'two', basedOn: sketch(1).revision }], 'owner');
    store.undo();

    expect([sketch().source, sketch(1).source]).toEqual(['one', '']);
  });
});

describe('undo', () => {
  test('undoing typing leaves what Claude proposed after it', () => {
    type(SOURCE.replace('title: string', 'title: number'));
    propose(`${sketch().source}\ntype Mood = string`);
    store.undo();

    expect(sketch()).toMatchObject({ source: `${SOURCE}\ntype Mood = string`, changes: [{ id: 'M1', state: 'proposed' }] });
    expect(store.current().history.at(-1)?.summary).toContain('kept what changed since in "Sketch 1"');
  });

  test('undoing something said takes it back, and its id is not used again', () => {
    store.apply([{ type: 'sayAboutSketch', sketch: 'sketch-1', said: 'Add a mood' }], 'owner');
    store.undo();
    expect(sketch().changes).toEqual([]);
    store.apply([{ type: 'sayAboutSketch', sketch: 'sketch-1', said: 'Add a mark' }], 'owner');

    expect(sketch().changes).toMatchObject([{ id: 'M2' }]);
  });

  test('something said that Claude has modelled since stays, and the history says so', () => {
    store.apply([{ type: 'sayAboutSketch', sketch: 'sketch-1', said: 'Add a mood' }], 'owner');
    propose(`${SOURCE}\ntype Mood = string`, 'M1');
    const revision = sketch().revision;
    store.undo();

    expect(sketch()).toMatchObject({ revision, changes: [{ id: 'M1', state: 'proposed' }] });
    expect(store.current().history.at(-1)?.summary).toStartWith('could not undo');
  });

  test('undoing an undone proposal brings its lines and its state back', () => {
    propose(`${SOURCE}\ntype Mood = string`);
    store.apply([{ type: 'undoSketchChange', change: 'M1' }], 'owner');
    expect(sketch().source).toBe(SOURCE);
    store.undo();

    expect(sketch()).toMatchObject({ source: `${SOURCE}\ntype Mood = string`, changes: [{ state: 'proposed' }] });
  });

  test('undoing a rename gives the references back their old name', () => {
    store.apply([{ type: 'addSketch', name: 'Planning', source: 'type A = Sketch1.Lesson' }], 'claude');
    store.apply([{ type: 'renameSketch', sketch: 'sketch-1', name: 'Learning loop' }], 'owner');
    store.undo();

    expect(sketch()).toMatchObject({ name: 'Sketch 1', codeName: 'Sketch1' });
    expect(sketch(1).source).toBe('type A = Sketch1.Lesson');
    expect(store.current().history.at(-1)?.summary).not.toContain('changed since');
  });

  test('starting the step is not undone', () => {
    const started = new BoardStore(join(scratchFolder, 'started.json'), 'Example topic');
    started.apply([{ type: 'startModelling' }], 'owner');

    expect(started.canUndo()).toBe(false);
  });
});

describe('references while sketches are renamed', () => {
  const sourceOf = (id: string) => store.current().sketches.find((candidate) => candidate.id === id)?.source;

  function rename(id: string, name: string, actor: 'owner' | 'claude' = 'owner'): void {
    store.apply([{ type: 'renameSketch', sketch: id, name }], actor);
  }

  function proposeFor(id: string, source: string, basedOn: number): void {
    store.apply([{ type: 'proposeSketchChange', sketch: id, source, basedOn, result: 'Changed it' }], 'claude');
  }

  test('a late proposal follows a rename made since it was read', () => {
    store.apply([{ type: 'addSketch', name: 'Planning', source: 'interface Plan {\n  l: Sketch1.Lesson\n}' }], 'owner');
    const basedOn = sketch(1).revision;
    rename('sketch-1', 'Learning');
    proposeFor('planning', 'interface Plan {\n  l: Sketch1.Lesson\n  m: Sketch1.Goal\n}', basedOn);

    expect(sourceOf('planning')).toBe('interface Plan {\n  l: Learning.Lesson\n  m: Learning.Goal\n}');
    expect(sketch(1).changes[0]).toMatchObject({ added: [{ text: '  m: Learning.Goal' }], removed: [] });
  });

  test('a proposal follows the rename also when the sketch itself had no reference yet', () => {
    store.apply([{ type: 'addSketch', name: 'Planning', source: 'type A = 1' }], 'owner');
    const basedOn = sketch(1).revision;
    rename('sketch-1', 'Learning');
    proposeFor('planning', 'type A = 1\ntype B = Sketch1.Lesson', basedOn);

    expect(sourceOf('planning')).toBe('type A = 1\ntype B = Learning.Lesson');
  });

  test('a late proposal follows two sketches that took over a name from each other', () => {
    store.apply([{ type: 'addSketch', name: 'Goals' }, { type: 'addSketch', name: 'Planning', source: 'type A = Sketch1.Lesson\ntype B = Goals.Goal' }], 'owner');
    const basedOn = sketch(2).revision;
    rename('sketch-1', 'Learning');
    rename('goals', 'Sketch 1');
    proposeFor('planning', 'type A = Sketch1.Lesson\ntype B = Goals.Goal\ntype C = Sketch1.Unit | Goals.Aim', basedOn);

    expect(sourceOf('planning')).toBe('type A = Learning.Lesson\ntype B = Sketch1.Goal\ntype C = Learning.Unit | Sketch1.Aim');
  });

  test('undoing a rename leaves a reference that had that name before it', () => {
    const planning = 'type A = Billing.Invoice\ntype B = Sketch2.Lesson';
    store.apply([{ type: 'addSketch', name: 'Sketch 2' }, { type: 'addSketch', name: 'Planning', source: planning }], 'owner');
    rename('sketch-2', 'Billing');
    expect(sourceOf('planning')).toBe('type A = Billing.Invoice\ntype B = Billing.Lesson');
    expect(store.undo().undone).toBe(true);

    expect(sourceOf('planning')).toBe(planning);
  });

  test('undoing a rename restores its references on a line that Claude changed since, and leaves the ones there before', () => {
    store.apply([{ type: 'addSketch', name: 'Sketch 2' }, { type: 'addSketch', name: 'Planning', source: 'type A = Billing.Invoice | Sketch2.Lesson' }], 'owner');
    rename('sketch-2', 'Billing');
    proposeFor('planning', 'type A = Billing.Invoice | null | Billing.Lesson', sketch(2).revision);
    store.undo();

    expect(sourceOf('planning')).toBe('type A = Billing.Invoice | null | Sketch2.Lesson');
  });

  test('an undone rename does not change what an older undo brings back', () => {
    const planning = 'type A = Billing.Invoice\ntype B = Sketch2.Lesson';
    store.apply([{ type: 'addSketch', name: 'Sketch 2' }, { type: 'addSketch', name: 'Planning', source: planning }], 'claude');
    store.apply([{ type: 'editSketch', sketch: 'planning', source: '', basedOn: sketch(2).revision }], 'owner');
    rename('sketch-2', 'Billing');
    store.undo();
    store.undo();

    expect(sourceOf('planning')).toBe(planning);
  });

  test('undoing a rename gives a recorded change its old lines back, so it can still be undone', () => {
    store.apply([{ type: 'addSketch', name: 'Planning', source: 'type A = 1' }], 'claude');
    proposeFor('planning', 'type A = 1\ntype B = Sketch1.Lesson', sketch(1).revision);
    rename('sketch-1', 'Learning');
    store.apply([{ type: 'keepSketchChange', change: 'M1' }], 'claude');
    store.undo();

    expect(sketch(1)).toMatchObject({ source: 'type A = 1\ntype B = Sketch1.Lesson', changes: [{ state: 'kept', added: [{ text: 'type B = Sketch1.Lesson' }] }] });
  });
});

test('an undo that takes nothing back says so', () => {
  store.apply([{ type: 'sayAboutSketch', sketch: 'sketch-1', said: 'Add a mood' }], 'owner');
  propose(`${SOURCE}\ntype Mood = string`, 'M1');

  expect(store.undo().undone).toBe(false);
});

describe('an edit whose answer was lost', () => {
  function edit(source: string, editId: string, basedOn = sketch().revision) {
    return { type: 'editSketch', sketch: 'sketch-1', source, basedOn, editId } as const;
  }

  test('is taken in once, together with what was sent along with it', () => {
    const request = [edit('one', 'edit-1'), { type: 'sayAboutSketch', sketch: 'sketch-1', said: 'Add a mood' } as const];
    store.apply(request, 'owner');
    propose('one\ntwo');
    const landed = structuredClone(store.current());

    expect(store.apply(request, 'owner')).toEqual({ revision: landed.revision, summaries: [] });
    expect(store.current()).toEqual(landed);
    expect(sketch().acceptedEditIds).toEqual(['edit-1']);
  });

  test('is recognised after a restart', () => {
    const request = [edit('one', 'edit-1')];
    store.apply(request, 'owner');
    type('one\ntwo');
    store = new BoardStore(boardFile(), 'Example topic');
    store.apply(request, 'owner');

    expect(sketch()).toMatchObject({ source: 'one\ntwo', acceptedEditIds: ['edit-1'] });
  });

  test('is accepted also when it changes nothing, without a new revision of the sketch', () => {
    const { revision } = sketch();
    store.apply([edit(SOURCE, 'edit-1')], 'owner');

    expect(sketch()).toMatchObject({ revision, acceptedEditIds: ['edit-1'] });
    expect(store.canUndo()).toBe(false);
  });

  test('stays accepted when the edit is undone or the sketch comes back', () => {
    store.apply([edit('one', 'edit-1')], 'owner');
    store.apply([edit('one', 'edit-2')], 'owner');
    expect(store.undo()).toMatchObject({ undone: true, keptIn: [] });
    expect(sketch()).toMatchObject({ source: SOURCE, acceptedEditIds: ['edit-1', 'edit-2'] });
    store.apply([{ type: 'removeSketch', sketch: 'sketch-1' }], 'owner');
    store.undo();

    expect(sketch().acceptedEditIds).toEqual(['edit-1', 'edit-2']);
  });

  test('is remembered for the last twenty edits, and not in a duplicate', () => {
    for (let i = 1; i <= 21; i++) store.apply([edit(`type A = ${i}`, `edit-${i}`)], 'owner');
    store.apply([{ type: 'duplicateSketch', sketch: 'sketch-1' }], 'owner');

    expect(sketch().acceptedEditIds).toHaveLength(20);
    expect(sketch().acceptedEditIds[0]).toBe('edit-2');
    expect(sketch(1).acceptedEditIds).toEqual([]);
  });

  test('is not accepted when the request is refused', () => {
    expect(() => store.apply([edit('one', 'edit-1', 0)], 'owner')).toThrow('read it again');
    expect(() => store.apply([edit('one', '')], 'owner')).toThrow(BoardActionError);
    expect(sketch().acceptedEditIds).toEqual([]);
  });

  test('a board file from before edit ids opens with none', () => {
    const olderSketch = { ...sketch(), acceptedEditIds: undefined };
    const oldFile = join(scratchFolder, 'older.json');
    writeFileSync(oldFile, JSON.stringify({ ...store.current(), sketches: [olderSketch] }));

    expect(new BoardStore(oldFile, 'Unused topic').current().sketches[0]?.acceptedEditIds).toEqual([]);
  });
});

describe('a late proposal with a code name that changed hands', () => {
  const proposed = 'type A = 1\ntype B = Loop.Lesson';

  function lateProposal(sourceOfSketch: string, changeHands: () => void): void {
    store.apply([{ type: 'addSketch', name: 'Loop' }, { type: 'addSketch', name: 'Other' }], 'owner');
    type(sourceOfSketch);
    const basedOn = sketch().revision;
    changeHands();
    type(`${sketch().source}\n\ntype U = 1`);
    store.apply([{ type: 'proposeSketchChange', sketch: 'sketch-1', source: proposed, basedOn, result: 'Added B' }], 'claude');
  }

  const renameBoth = () => {
    store.apply([{ type: 'renameSketch', sketch: 'loop', name: 'Learning' }], 'owner');
    store.apply([{ type: 'renameSketch', sketch: 'other', name: 'Loop' }], 'owner');
  };

  test('is refused when Claude may have read the sketch before or after that', () => {
    expect(() => lateProposal('type A = 1', renameBoth)).toThrow('read it again');
    expect(sketch().source).toBe('type A = 1\n\ntype U = 1');
  });

  test('is refused also when the name went from a removed sketch to a new one', () => {
    expect(() => lateProposal('type A = 1', () => {
      store.apply([{ type: 'removeSketch', sketch: 'loop' }], 'owner');
      store.apply([{ type: 'addSketch', name: 'Loop' }], 'owner');
    })).toThrow('read it again');
  });

  test('follows the first owner when the sketch referred to it, since the rename then shows in its revision', () => {
    lateProposal('type A = 1\ntype C = Loop.Unit', renameBoth);

    expect(sketch().source).toContain('type B = Learning.Lesson');
  });

  test('is taken in when the name changed hands before the sketch was last changed', () => {
    store.apply([{ type: 'addSketch', name: 'Loop' }], 'owner');
    store.apply([{ type: 'removeSketch', sketch: 'loop' }], 'owner');
    store.apply([{ type: 'addSketch', name: 'Loop' }], 'owner');
    type('type A = 1');
    const basedOn = sketch().revision;
    type('type A = 1\n\ntype U = 1');
    store.apply([{ type: 'proposeSketchChange', sketch: 'sketch-1', source: proposed, basedOn, result: 'Added B' }], 'claude');

    expect(sketch().source).toContain('type B = Loop.Lesson');
  });
});

test('a board file from before the Model step opens, and the step can start on it', () => {
  const oldFile = join(scratchFolder, 'old.json');
  writeFileSync(oldFile, JSON.stringify({ revision: 12, topic: 'Example topic', phase: 'decide', ideas: [], history: [] }));
  const old = new BoardStore(oldFile, 'Unused topic');

  expect(old.current()).toMatchObject({ phase: 'decide', modelStarted: false, sketches: [] });
  old.apply([{ type: 'startModelling' }], 'owner');
  expect(new BoardStore(oldFile, 'Unused topic').current()).toMatchObject({ phase: 'model', sketches: [{ name: 'Sketch 1', revision: 13 }] });
});

describe('a proposal on a source User has typed in since', () => {
  function proposeOn(basedOn: number, source: string): void {
    store.apply([{ type: 'proposeSketchChange', sketch: 'sketch-1', source, basedOn, result: 'Added a status' }], 'claude');
  }

  const withStatus = SOURCE.replace('title: string', 'title: string\n  status: string');

  test('is merged when it touches other lines, and undoing it leaves what User typed', () => {
    const readRevision = sketch().revision;
    type(SOURCE.replace('text: string', 'text: string\n  due'));
    type(SOURCE.replace('text: string', 'text: string\n  due: Date'));
    proposeOn(readRevision, withStatus);

    expect(sketch().source).toBe(withStatus.replace('text: string', 'text: string\n  due: Date'));
    expect(sketch().changes[0]?.added.map((line) => line.text)).toEqual(['  status: string']);

    store.apply([{ type: 'undoSketchChange', change: 'M1' }], 'owner');
    expect(sketch().source).toBe(SOURCE.replace('text: string', 'text: string\n  due: Date'));
  });

  test.each(['User', 'Claude'])('keeps each field in its own model when %s adds a model that looks the same', (addsNote) => {
    const base = 'interface Run {\n  id: string\n}\n\ninterface Stage {\n  id: string\n}';
    const withUser = base.replace(/\}$/, '  user: string\n}');
    const withNote = `${base.replace('id', 'key')}\n\ninterface Note {\n  id: string\n}`;
    type(base);
    const readRevision = sketch().revision;
    type(addsNote === 'User' ? withNote : withUser);
    proposeOn(readRevision, addsNote === 'User' ? withUser : withNote);

    expect(sketch().source).toBe('interface Run {\n  key: string\n}\n\ninterface Stage {\n  id: string\n  user: string\n}\n\ninterface Note {\n  id: string\n}');

    store.apply([{ type: 'undoSketchChange', change: 'M1' }], 'owner');
    expect(sketch().source).toBe(addsNote === 'User' ? withNote : withUser);
  });

  test('is refused when both changed the same line, and nothing changes', () => {
    const readRevision = sketch().revision;
    const typed = SOURCE.replace('title: string', 'title: number');
    type(typed);

    expect(() => proposeOn(readRevision, SOURCE.replace('title: string', 'title: Title'))).toThrow('read it again');
    expect(sketch()).toMatchObject({ source: typed, changes: [] });
  });

  test('is refused after a restart, when the older source is gone', () => {
    const readRevision = sketch().revision;
    type(SOURCE.replace('text: string', 'text: number'));
    store = new BoardStore(boardFile(), 'Example topic');

    expect(() => proposeOn(readRevision, withStatus)).toThrow('read it again');
  });
});

describe('a model that one side deletes and the other side changed', () => {
  const [lesson = '', goal = ''] = SOURCE.split('\n\n');
  const changedGoal = goal.replace('  text: string', '  text: string\n  due: Date');
  const withDue = `${lesson}\n\n${changedGoal}`;

  test.each([['User', lesson, withDue], ['Claude', withDue, lesson]])('stays whole when %s deletes it', (_, typed, proposed) => {
    const withTopic = (source: string) => source.replace('  title: string', '  title: string\n  topic: string');
    const basedOn = sketch().revision;
    type(typed);
    store.apply([{ type: 'proposeSketchChange', sketch: 'sketch-1', source: withTopic(proposed), basedOn, result: 'Changed it' }], 'claude');

    expect(sketch().source).toBe(withTopic(withDue));
  });

  test('stays when Claude added it, and the answer to the undo says so', () => {
    type(lesson);
    propose(SOURCE);
    type(withDue);

    expect(store.apply([{ type: 'undoSketchChange', change: 'M1' }], 'owner').summaries).toEqual(['undid M1 in the sketch "Sketch 1"; Goal stays, since it changed after M1']);
    expect(sketch().source).toBe(withDue);
  });

  test('gives its field to no model that was there already, also after a restart', () => {
    const note = 'interface Note {\n  id: string\n  text: string\n}';
    const stage = note.replace('Note', 'Stage');
    type(`${note.replace('\n}', '\n  due: Date\n}')}\n\n${stage.replace('  id: string\n', '')}`);
    propose(`${note}\n\n${stage.replace('  id: string\n', '')}`);
    type(stage);
    store = new BoardStore(boardFile(), 'Example topic');
    store.apply([{ type: 'undoSketchChange', change: 'M1' }], 'owner');

    expect(sketch().source).toBe(stage);
  });
});

test('an undo that takes only part back names the sketch where the rest stayed', () => {
  type(SOURCE.replace('title: string', 'title: number').replace('text: string', 'text: number'));
  propose(sketch().source.replace('title: number', 'title: Title'));

  expect(store.undo()).toMatchObject({ undone: true, keptIn: ['Sketch 1'] });
  expect(sketch().source).toBe(SOURCE.replace('title: string', 'title: Title'));
});

describe('an undo of typing that Claude has written inside since', () => {
  test('leaves a replacement as it is, without putting the old line beside the new ones', () => {
    propose('interface A {\n  old: string\n}');
    type('interface A {\n  one: string\n  two: string\n}');
    propose('interface A {\n  one: string\n  mid: string\n  two: string\n}');
    const source = sketch().source;

    expect(store.undo()).toMatchObject({ undone: false });
    expect(sketch().source).toBe(source);
  });

  test('leaves a model that was typed in an empty sketch as it is', () => {
    propose('');
    type('interface B {\n  text: string\n}');
    propose('interface B {\n  text: string\n  title: string\n}');
    const source = sketch().source;

    expect(store.undo()).toMatchObject({ undone: false });
    expect(sketch().source).toBe(source);
  });
});
