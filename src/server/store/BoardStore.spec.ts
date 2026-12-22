import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { existsSync, mkdirSync, rmdirSync } from 'node:fs';
import type { Board } from '../../shared/board.ts';
import { BoardFileError } from '../adapters/board-file/BoardFileError.ts';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import { ScratchBoard } from '../testing/ScratchBoard.ts';

/**
 * What every action shares: a list lands whole or not at all, each change raises the revision and is told in the history, a
 * reader can ask what changed since a revision, User's changes can be undone, and the board survives a restart.
 */

let scratch: ScratchBoard;

beforeEach(() => {
  scratch = new ScratchBoard();
});

afterEach(() => scratch.remove());

describe('a list of actions', () => {
  test('lands as one revision, with a sentence per action', () => {
    expect(scratch.store.apply([{ type: 'addIdea', label: 'Baseline' }, { type: 'pin', idea: 'Baseline', pinned: true }], 'claude')).toEqual({
      revision: 1, summaries: ['added "Baseline" (claude)', 'pinned "Baseline" as central'],
    });

    expect(scratch.board.history).toEqual([
      { revision: 1, actor: 'claude', summary: 'added "Baseline" (claude)', kind: 'change' },
      { revision: 1, actor: 'claude', summary: 'pinned "Baseline" as central', kind: 'change' },
    ]);
  });

  test('changes nothing on the board, in the file and for the listeners when its last action is refused', () => {
    scratch.owner({ type: 'addIdea', label: 'Baseline' });
    const boardBefore = structuredClone(scratch.board);
    const fileBefore = scratch.readFile();
    const heard: Board[] = [];
    scratch.store.subscribe((board) => heard.push(board));

    expect(() => scratch.owner(
      { type: 'addIdea', label: 'Outcomes', buildsOn: ['Baseline'], cluster: 'Measuring' },
      { type: 'removeIdea', idea: 'Baseline' },
      { type: 'pin', idea: 'Missing', pinned: true },
    )).toThrow(new BoardActionError('No idea matches "Missing"'));
    expect(scratch.board).toEqual(boardBefore);
    expect(scratch.readFile()).toBe(fileBefore);
    expect(heard).toEqual([]);
    scratch.store.undo();
    expect(scratch.board.ideas).toEqual([]);
  });

  test('is refused when it is empty', () => {
    expect(() => scratch.owner()).toThrow(new BoardActionError('No actions given'));
  });

  test('is refused when it holds an action that does not exist', () => {
    expect(() => scratch.send([{ type: 'explode' }])).toThrow(new BoardActionError('Unknown action type "explode"'));
    expect(() => scratch.send([{ type: 'toString' }])).toThrow(new BoardActionError('Unknown action type "toString"'));
    expect(() => scratch.store.apply(JSON.parse('[{}]'), 'claude')).toThrow(new BoardActionError('Unknown action type "undefined"'));
  });

  test('tells the changes before the requests in the history, and in their own order in the answer', () => {
    scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage' }] });

    const summaries = scratch.owner(
      { type: 'answerDecision', decision: 'D1', text: 'Keep it' },
      { type: 'setTopic', topic: 'Another topic' },
      { type: 'requestPlan' },
    );

    expect(summaries).toEqual(['set the topic to "Another topic"', 'answered D1: "Keep it"', 'asked Claude to write the plan']);
    expect(scratch.board.history.slice(-3).map((entry) => entry.kind)).toEqual(['change', 'request', 'request']);
  });
});

describe('a change that cannot be written', () => {
  /** A folder in the place of the temporary file makes each write fail. */
  function whileWritesFail(attempt: () => void): void {
    mkdirSync(`${scratch.file}.tmp`);

    try {
      expect(attempt).toThrow(BoardFileError);
    } finally {
      rmdirSync(`${scratch.file}.tmp`);
    }
  }

  const sketchRevision = () => scratch.board.sketches.find((sketch) => sketch.name === 'Example')?.revision ?? 0;

  function addSketch(source: string): void {
    scratch.claude({ type: 'startModelling' }, { type: 'removeSketch', sketch: 'Sketch 1' }, { type: 'addSketch', name: 'Example', source });
  }

  function edit(source: string): void {
    scratch.owner({ type: 'editSketch', sketch: 'Example', source, basedOn: sketchRevision() });
  }

  test('is not on the board, in the file, in the undo history or with the listeners', () => {
    scratch.owner({ type: 'addIdea', label: 'Baseline' });
    const boardBefore = structuredClone(scratch.board);
    const fileBefore = scratch.readFile();
    const heard: Board[] = [];
    scratch.store.subscribe((board) => heard.push(board));
    whileWritesFail(() => scratch.owner({ type: 'addIdea', label: 'Outcomes' }));

    expect(scratch.board).toEqual(boardBefore);
    expect(scratch.readFile()).toBe(fileBefore);
    expect(heard).toEqual([]);
    expect(scratch.store.undo().summaries).toEqual(['undid: added "Baseline" (owner)']);
  });

  test('can be an undo, which can then be done again', () => {
    scratch.owner({ type: 'addIdea', label: 'Baseline' });
    const boardBefore = structuredClone(scratch.board);
    const heard: Board[] = [];
    scratch.store.subscribe((board) => heard.push(board));
    whileWritesFail(() => scratch.store.undo());

    expect(scratch.board).toEqual(boardBefore);
    expect(heard).toEqual([]);
    expect(scratch.store.canUndo()).toBe(true);
    scratch.store.undo();
    expect(scratch.board.ideas).toEqual([]);
    expect(scratch.store.canUndo()).toBe(false);
  });

  test('leaves no source behind that a later proposal is merged with', () => {
    addSketch('first\nmiddle\nlast');
    whileWritesFail(() => edit('lost\nmiddle\nlast'));
    edit('first\nmiddle\nlast, typed');
    const readRevision = sketchRevision();
    edit('first, typed\nmiddle\nlast, typed');
    scratch.claude({ type: 'proposeSketchChange', sketch: 'Example', source: 'first\nmiddle\nlast, typed\nproposed', basedOn: readRevision, result: 'Added a line' });

    expect(scratch.board.sketches[0]?.source).toBe('first, typed\nmiddle\nlast, typed\nproposed');
  });

  test('leaves typing one history entry and one undo step', () => {
    addSketch('');
    edit('a');
    const entries = scratch.board.history.length;
    whileWritesFail(() => edit('ab'));
    expect(scratch.board.history).toHaveLength(entries);
    edit('abc');

    expect(scratch.board.history).toHaveLength(entries);
    scratch.store.undo();
    expect(scratch.board.sketches[0]?.source).toBe('');
  });
});

describe('listeners', () => {
  test('hear of a change when it can be undone already', () => {
    const undoable: boolean[] = [];
    scratch.store.subscribe(() => undoable.push(scratch.store.canUndo()));
    scratch.owner({ type: 'addIdea', label: 'Baseline' });
    scratch.store.undo();

    expect(undoable).toEqual([true, false]);
  });

  test('hear every new board until they leave', () => {
    const revisions: number[] = [];
    const leave = scratch.store.subscribe((board) => revisions.push(board.revision));
    scratch.owner({ type: 'addIdea', label: 'Baseline' });
    scratch.store.undo();
    leave();
    scratch.owner({ type: 'addIdea', label: 'Outcomes' });

    expect(revisions).toEqual([1, 2]);
  });
});

describe('what changed since a revision', () => {
  beforeEach(() => {
    scratch.claude({ type: 'addIdea', label: 'Baseline' }, { type: 'addIdea', label: 'Outcomes', buildsOn: ['Baseline'], cluster: 'Measuring' });
    scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage' }, { title: 'Format' }] });
    scratch.claude({ type: 'setPlan', markdown: '# Plan' }, { type: 'addResearch', question: 'What is usual?' });
  });

  test('is everything for a reader that saw nothing', () => {
    const { board } = scratch;

    expect(scratch.store.changesSince(0)).toEqual({
      revision:  3,
      since:     0,
      history:   board.history,
      ideas:     board.ideas,
      links:     board.links,
      clusters:  board.clusters,
      decisions: board.decisions,
      sketches:  [],
      research:  board.research,
      phase:     'explore',
      plan:      board.plan,
      ending:    null,
      removals:  [],
    });
    expect(Object.keys(scratch.store.changesSince(0))).toEqual([
      'revision', 'since', 'history', 'ideas', 'links', 'clusters', 'decisions', 'sketches', 'research', 'phase', 'plan', 'ending', 'removals',
    ]);
  });

  test('is only what a later revision touched', () => {
    scratch.owner({ type: 'pin', idea: 'Baseline', pinned: true }, { type: 'removeCluster', cluster: 'Measuring' });
    scratch.owner({ type: 'dropDecision', decision: 'D2' });
    const changes = scratch.store.changesSince(3);

    expect(changes).toMatchObject({ revision: 5, since: 3, links: [], clusters: [], research: [], plan: null, removals: [{ kind: 'cluster', id: 'cluster-measuring', revision: 4 }] });
    expect(changes.ideas.map((idea) => idea.id)).toEqual(['baseline', 'outcomes']);
    expect(changes.decisions.map((decision) => decision.id)).toEqual(['D2']);
    expect(changes.history.map((entry) => entry.revision)).toEqual([4, 4, 5]);
  });

  test('holds the phase and the ending also when nothing changed', () => {
    scratch.owner({ type: 'setPhase', phase: 'plan' }, { type: 'endSession', choice: 'Build it' });

    expect(scratch.store.changesSince(4)).toMatchObject({ history: [], ideas: [], phase: 'plan', ending: 'Build it' });
  });

  test('is nothing for a reader ahead of the board, and for one that names no number', () => {
    expect(scratch.store.changesSince(Number.MAX_SAFE_INTEGER)).toMatchObject({ revision: 3, history: [], ideas: [], plan: null });
    expect(scratch.store.changesSince(Number.NaN)).toMatchObject({ revision: 3, history: [], ideas: [], plan: null });
  });
});

describe('undo', () => {
  test('is refused when there is nothing to undo', () => {
    expect(scratch.store.canUndo()).toBe(false);
    expect(() => scratch.store.undo()).toThrow(new BoardActionError('Nothing to undo'));
  });

  test('takes back what User added, as a new revision with its own sentence', () => {
    scratch.owner({ type: 'addIdea', label: 'Baseline', cluster: 'Measuring' }, { type: 'addIdea', label: 'Outcomes', buildsOn: ['Baseline'] });
    expect(scratch.store.canUndo()).toBe(true);

    const undid = 'undid: added "Baseline" (owner); added "Outcomes" (owner), builds on "Baseline"';
    expect(scratch.store.undo()).toEqual({ revision: 2, summaries: [undid], undone: true, keptIn: [] });
    expect(scratch.board).toMatchObject({ ideas: [], links: [], clusters: [], history: [{}, {}, { revision: 2, actor: 'owner', summary: undid, kind: 'change' }] });

    expect(scratch.board.removals).toEqual([
      { kind: 'idea', id: 'baseline', revision: 2 },
      { kind: 'cluster', id: 'cluster-measuring', revision: 2 },
      { kind: 'idea', id: 'outcomes', revision: 2 },
      { kind: 'link', id: 'outcomes--builds-on--baseline', revision: 2 },
    ]);
    expect(scratch.store.canUndo()).toBe(false);
  });

  test('brings back what User removed, at the end of its list', () => {
    scratch.claude({ type: 'addIdea', label: 'Baseline' }, { type: 'addIdea', label: 'Outcomes', buildsOn: ['Baseline'] });
    const baseline = scratch.idea('baseline');
    scratch.owner({ type: 'removeIdea', idea: 'Baseline' });
    scratch.store.undo();

    expect(scratch.board.ideas.map((idea) => idea.id)).toEqual(['outcomes', 'baseline']);
    expect(scratch.idea('baseline')).toEqual({ ...baseline, revision: 3 });
    expect(scratch.links()).toEqual(['outcomes--builds-on--baseline']);
  });

  test('restores only what User changed, so a later change to the same idea stays', () => {
    scratch.claude({ type: 'addIdea', label: 'Baseline' });
    scratch.owner({ type: 'pin', idea: 'Baseline', pinned: true });
    scratch.claude({ type: 'describeIdea', idea: 'Baseline', reason: 'It is measurable' });

    expect(scratch.store.undo()).toMatchObject({ undone: true, keptIn: [] });
    expect(scratch.idea('baseline')).toMatchObject({ pinned: false, reason: 'It is measurable', revision: 4 });
  });

  test('of the change with a given revision is refused when that is not the last one', () => {
    const { revision: first } = scratch.store.apply([{ type: 'addIdea', label: 'First' }], 'owner');
    const { revision: second } = scratch.store.apply([{ type: 'addIdea', label: 'Second' }], 'owner');
    scratch.claude({ type: 'addIdea', label: 'Third' });
    const boardBefore = structuredClone(scratch.board);

    expect(() => scratch.store.undo(first)).toThrow(new BoardActionError('This is not your last change any more; undo the later ones first'));
    expect(() => scratch.store.undo(3)).toThrow(new BoardActionError('This change cannot be undone, or it was undone already'));
    expect(scratch.board).toEqual(boardBefore);
    scratch.store.undo(second);
    expect(() => scratch.store.undo(second)).toThrow(BoardActionError);
    scratch.store.undo(first);
    expect(scratch.board.ideas.map((idea) => idea.label)).toEqual(['Third']);
    expect(() => scratch.store.undo(first)).toThrow('was undone already');
  });

  test('of typing takes the revision of its last edit', () => {
    scratch.claude({ type: 'startModelling' });
    const type = (source: string) => scratch.store.apply([{ type: 'editSketch', sketch: 'Sketch 1', source, basedOn: scratch.board.revision }], 'owner').revision;
    type('a');
    const revision = type('ab');

    expect(scratch.store.undo(revision).undone).toBe(true);
    expect(scratch.board.sketches[0]?.source).toBe('');
  });

  test('is not for the point in focus alone, so the work of Claude on it stays', () => {
    scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage' }, { title: 'Format' }] });
    scratch.owner({ type: 'focusDecision', decision: 'D2' });
    scratch.claude({ type: 'updateDecision', decision: 'D2', whyItMatters: 'It is read by hand' }, { type: 'decide', decision: 'D2', outcome: 'JSON' });

    expect(() => scratch.store.undo()).toThrow(new BoardActionError('Nothing to undo'));
    expect(scratch.decision('D2')).toMatchObject({ state: 'decided', outcome: 'JSON', whyItMatters: 'It is read by hand' });
  });

  test('of an answer that Claude settled since leaves both points, and says so', () => {
    scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage' }, { title: 'Format' }] });
    scratch.owner({ type: 'answerDecision', decision: 'D1', text: 'A file' }, { type: 'focusDecision', decision: 'D2' });
    scratch.claude({ type: 'updateDecision', decision: 'D2', whyItMatters: 'It is read by hand' }, { type: 'decide', decision: 'D1', outcome: 'One file' });

    expect(scratch.store.undo()).toMatchObject({ undone: false, keptIn: ['D1'], summaries: [expect.stringContaining('could not undo, because "D1" changed since: ')] });
    expect(scratch.board).toMatchObject({ focusDecisionId: 'D2', decisions: [{ state: 'decided', outcome: 'One file', answer: { text: 'A file' } }, { whyItMatters: 'It is read by hand' }] });
  });

  test('of an answer leaves what Claude wrote on the points since', () => {
    scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage' }, { title: 'Format', dependsOn: ['D1'] }] });
    scratch.owner({ type: 'answerDecision', decision: 'D1', text: 'A file' }, { type: 'focusDecision', decision: 'D2' });
    scratch.claude({ type: 'updateDecision', decision: 'D1', buildsOn: 'Nothing' }, { type: 'updateDecision', decision: 'D2', flip: 'More readers' });

    expect(scratch.store.undo()).toMatchObject({ undone: true, keptIn: [] });
    expect(scratch.board).toMatchObject({ focusDecisionId: 'D1', decisions: [{ state: 'open', answer: null, buildsOn: 'Nothing' }, { flip: 'More readers' }] });
  });

  test('takes an entity that it puts back off the removals', () => {
    scratch.claude({ type: 'addIdea', label: 'Baseline' }, { type: 'addIdea', label: 'Outcomes', buildsOn: ['Baseline'] });
    scratch.owner({ type: 'removeIdea', idea: 'Baseline' });
    expect(scratch.store.changesSince(1).removals).toHaveLength(2);
    scratch.store.undo();

    expect(scratch.store.changesSince(1)).toMatchObject({ removals: [], ideas: [{ id: 'baseline' }], links: [{ id: 'outcomes--builds-on--baseline' }] });
  });

  test('takes only the changes of User, the newest first, and leaves those of Claude', () => {
    scratch.owner({ type: 'addIdea', label: 'First' });
    scratch.owner({ type: 'addIdea', label: 'Second' });
    scratch.claude({ type: 'addIdea', label: 'Third' });
    scratch.store.undo();
    expect(scratch.board.ideas.map((idea) => idea.label)).toEqual(['First', 'Third']);
    scratch.store.undo();
    expect(scratch.board.ideas.map((idea) => idea.label)).toEqual(['Third']);
    expect(scratch.store.canUndo()).toBe(false);
  });

  test('brings back a decision together with the point in focus and the phase', () => {
    scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage' }, { title: 'Format' }] });
    scratch.owner({ type: 'removeDecision', decision: 'D1' }, { type: 'setPhase', phase: 'decide' });
    scratch.store.undo();

    expect(scratch.board).toMatchObject({ focusDecisionId: 'D1', phase: 'explore', decisions: [{ id: 'D2' }, { id: 'D1' }] });
  });

  test('of an answer goes back to the answered point, unless the focus moved on since', () => {
    scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage' }, { title: 'Format' }, { title: 'Editor' }] });
    const answer = () => scratch.owner({ type: 'answerDecision', decision: 'D1', text: 'A file' }, { type: 'focusDecision', decision: 'D2' });
    answer();
    scratch.store.undo();
    expect(scratch.board).toMatchObject({ focusDecisionId: 'D1', decisions: [{ state: 'open', answer: null }, {}, {}] });
    answer();
    scratch.claude({ type: 'focusDecision', decision: 'D3' });
    scratch.store.undo();

    expect(scratch.board).toMatchObject({ focusDecisionId: 'D3', decisions: [{ state: 'open', answer: null }, {}, {}] });
  });

  test('of a reopened point leaves the tab that User opened since', () => {
    scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage' }] }, { type: 'decide', decision: 'D1', outcome: 'A file' }, { type: 'setPlan', markdown: '# Plan' }, { type: 'setPhase', phase: 'plan' });
    scratch.owner({ type: 'reopenDecision', decision: 'D1' }, { type: 'setPhase', phase: 'decide' });
    scratch.owner({ type: 'setPhase', phase: 'explore' });
    scratch.store.undo();

    expect(scratch.board).toMatchObject({ phase: 'explore', decisions: [{ state: 'decided' }] });
  });

  test('puts no point in focus that is gone since', () => {
    scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage' }, { title: 'Format' }] });
    scratch.owner({ type: 'answerDecision', decision: 'D2', text: 'JSON' }, { type: 'focusDecision', decision: 'D2' });
    scratch.claude({ type: 'removeDecision', decision: 'D1' });
    scratch.store.undo();

    expect(scratch.board).toMatchObject({ focusDecisionId: 'D2', decisions: [{ id: 'D2' }] });
  });

  test('leaves the phase where it is when the change was not about a decision', () => {
    scratch.owner({ type: 'addIdea', label: 'Baseline' }, { type: 'setPhase', phase: 'decide' });
    scratch.store.undo();

    expect(scratch.board).toMatchObject({ phase: 'decide', ideas: [] });
  });

  test('has nothing to take back after an action that touches no idea, link, cluster, decision or sketch', () => {
    scratch.owner({ type: 'setTopic', topic: 'Another topic' }, { type: 'setPhase', phase: 'plan' }, { type: 'requestPlan' });

    expect(scratch.store.canUndo()).toBe(false);
  });

  test('goes back a hundred changes', () => {
    for (let i = 1; i <= 101; i++) scratch.owner({ type: 'addIdea', label: `Idea ${i}` });

    for (let i = 1; i <= 100; i++) scratch.store.undo();
    expect(scratch.store.canUndo()).toBe(false);
    expect(scratch.board.ideas.map((idea) => idea.label)).toEqual(['Idea 1']);
  });

  test('is forgotten in a restart', () => {
    scratch.owner({ type: 'addIdea', label: 'Baseline' });

    expect(scratch.reopen().canUndo()).toBe(false);
  });
});

describe('the history and the removals', () => {
  test('keep the last 300 entries and the last 500 removals', () => {
    for (let i = 1; i <= 301; i++) scratch.claude({ type: 'setTopic', topic: `Topic ${i}` });
    expect(scratch.board.history).toHaveLength(300);
    expect(scratch.board.history[0]?.summary).toBe('set the topic to "Topic 2"');
    const added = Array.from({ length: 501 }, (_, index) => ({ type: 'addIdea', label: `Idea ${index + 1}` }) as const);
    scratch.claude(...added);
    scratch.claude(...added.map(({ label }) => ({ type: 'removeIdea', idea: label }) as const));

    expect(scratch.board.removals).toHaveLength(500);
    expect(scratch.board.removals[0]?.id).toBe('idea-2');
  });
});

describe('the board file', () => {
  test('is made at once for a new brainstorm, with every field of the board', () => {
    expect(scratch.readFile()).toBe(`${JSON.stringify({
      phase:                 'explore',
      decisionsStarted:      false,
      decisionListRequested: false,
      focusDecisionId:       null,
      links:                 [],
      clusters:              [],
      decisions:             [],
      decisionCount:         0,
      modelStarted:          false,
      sketchChangeCount:     0,
      plan:                  null,
      planCommentCount:      0,
      ending:                null,
      research:              [],
      history:               [],
      removals:              [],
      revision:              0,
      topic:                 'Example topic',
      sketches:              [],
      ideas:                 [],
    }, null, 2)}\n`);
  });

  test('holds every change at once, and leaves no temporary file behind', () => {
    scratch.owner({ type: 'addIdea', label: 'Baseline' });

    expect(scratch.readFile()).toBe(`${JSON.stringify(scratch.board, null, 2)}\n`);
    expect(existsSync(`${scratch.file}.tmp`)).toBe(false);
  });

  test('brings back the same board after a restart, and its topic wins from the given one', () => {
    scratch.claude({ type: 'addIdea', label: 'Baseline', place: 'arrived', source: 'We need a baseline', reason: 'It is measurable' });
    scratch.claude({ type: 'addIdea', label: 'Outcomes', buildsOn: ['Baseline'], cluster: 'Measuring' });
    scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage', options: [{ key: 'A', label: 'A file', caseFor: '', caseAgainst: '', leadsTo: '' }] }] });
    scratch.owner({ type: 'answerDecision', decision: 'D1', option: 'A' });
    scratch.claude({ type: 'setPlan', markdown: '# Plan' }, { type: 'addResearch', question: 'What is usual?', ideas: ['Baseline'] });
    scratch.owner({ type: 'commentOnPlan', blockIndex: 0, excerpt: 'Plan', text: 'Shorter' }, { type: 'startModelling' });
    const before = JSON.stringify(scratch.board);
    const fileBefore = scratch.readFile();

    expect(JSON.stringify(scratch.reopen('Another topic').current())).toBe(before);
    expect(scratch.readFile()).toBe(fileBefore);
  });

  test('is not written when an existing one opens', () => {
    const text = '{"revision":3,"topic":"Example topic"}';
    scratch.writeFile(text);
    scratch.reopen();

    expect(scratch.readFile()).toBe(text);
  });

  test('opens when it holds no more than a revision and a topic', () => {
    scratch.writeFile('{"revision":3,"topic":"Older topic"}');

    expect(scratch.reopen().current()).toMatchObject({ revision: 3, topic: 'Older topic', phase: 'explore', ideas: [], links: [], decisions: [], plan: null, sketches: [] });
    expect(scratch.owner({ type: 'addIdea', label: 'Baseline' })).toEqual(['added "Baseline" (owner)']);
    expect(scratch.board.revision).toBe(4);
  });

  test('returns the ideas of the former Settled list to the graph', () => {
    scratch.claude({ type: 'addIdea', label: 'Baseline' }, { type: 'addIdea', label: 'Outcomes' });
    scratch.claude({ type: 'move', idea: 'Outcomes', to: 'parked' });
    scratch.writeFile(scratch.readFile().replace('"place": "board"', '"place": "settled"'));

    expect(scratch.reopen().current().ideas.map((idea) => idea.place)).toEqual(['board', 'parked']);
  });

  test('keeps fields it does not know, also after a change', () => {
    scratch.writeFile('{"revision":3,"topic":"Older topic","mood":"calm"}');
    scratch.reopen();
    scratch.owner({ type: 'addIdea', label: 'Baseline' });

    expect(JSON.parse(scratch.readFile())).toMatchObject({ mood: 'calm', revision: 4 });
  });

  test('stops the server and stays as it is when it holds no JSON', () => {
    const text = '{"revision": 3, "topic": "Exam';
    scratch.writeFile(text);

    expect(() => scratch.reopen()).toThrow();
    expect(scratch.readFile()).toBe(text);
  });
});
