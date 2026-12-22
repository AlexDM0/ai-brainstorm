import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { Action } from '../../shared/board.ts';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import { ScratchBoard } from '../testing/ScratchBoard.ts';

/** How points come on the list, what they hold, and how they leave it. */

let scratch: ScratchBoard;

beforeEach(() => {
  scratch = new ScratchBoard();
});

afterEach(() => scratch.remove());

describe('asking for the list', () => {
  test('is a request, and opens Decide', () => {
    expect(scratch.owner({ type: 'requestDecisionList' })).toEqual(['asked Claude to draft the decision list']);
    expect(scratch.board).toMatchObject({ decisionListRequested: true, phase: 'decide', history: [{ kind: 'request' }] });
  });

  test('names the open points of the sketches', () => {
    expect(scratch.owner({ type: 'requestDecisionList', openPoints: [' Goals · Goal.text ', 'Goals · Goal.due'] }))
      .toEqual(['asked Claude to draft the decision list, with the open points of the sketches: Goals · Goal.text; Goals · Goal.due']);
  });

  test('is told on one line, also when an open point has more', () => {
    expect(scratch.owner({ type: 'requestDecisionList', openPoints: ['Goals ·\nGoal.text'] })).toEqual(['asked Claude to draft the decision list, with the open points of the sketches: Goals · Goal.text']);
  });

  test('is refused for open points that are no list of texts', () => {
    const refusal = new BoardActionError('"openPoints" must be a list of texts');

    expect(() => scratch.send([{ type: 'requestDecisionList', openPoints: 'Goal.text' }])).toThrow(refusal);
    expect(() => scratch.send([{ type: 'requestDecisionList', openPoints: [1] }])).toThrow(refusal);
    expect(() => scratch.owner({ type: 'requestDecisionList', openPoints: [' '] })).toThrow(new BoardActionError('"openPoints" must be a non-empty text'));
  });
});

describe('proposing the list', () => {
  test('numbers the points, starts deciding and puts the first in focus; a point without a kind is contested', () => {
    scratch.owner({ type: 'requestDecisionList' });

    expect(scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage' }, { kind: 'assumptions', assumptions: [{ text: 'One user' }] }, { title: 'Format', kind: 'redLine' }] }))
      .toEqual(['proposed 3 decision points and started deciding: D1 "Storage"; A "Working assumptions"; D2 "Format"']);
    expect(scratch.board).toMatchObject({ decisionListRequested: false, decisionsStarted: true, focusDecisionId: 'D1' });
    expect(scratch.board.decisions.map(({ id, kind, state, revision }) => ({ id, kind, state, revision }))).toEqual([
      { id: 'D1', kind: 'contested', state: 'open', revision: 2 },
      { id: 'A', kind: 'assumptions', state: 'open', revision: 2 },
      { id: 'D2', kind: 'redLine', state: 'open', revision: 2 },
    ]);
  });

  test('replaces points that were added before deciding started, and gives none of their numbers out again', () => {
    scratch.claude({ type: 'addDecision', title: 'Storage' }, { type: 'addDecision', title: 'Format' });
    scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Audience' }] });

    expect(scratch.board).toMatchObject({ decisions: [{ id: 'D3', title: 'Audience' }], removals: [{ kind: 'decision', id: 'D1', revision: 2 }, { kind: 'decision', id: 'D2', revision: 2 }] });
  });

  test('is refused when a point depends on a number that is not on the list, and says which numbers it gets', () => {
    scratch.claude({ type: 'addDecision', title: 'Early' });
    const before = structuredClone(scratch.board);
    const list = (dependsOn: string): Action => ({ type: 'proposeDecisions', decisions: [{ title: 'Storage' }, { title: 'Format', dependsOn: [dependsOn] }] });

    expect(() => scratch.claude(list('D1'))).toThrow(
      new BoardActionError('The point "Format" depends on D1, which is not on this list; the points of this list get the numbers D2, D3. Send it again with those'),
    );
    expect(scratch.board).toEqual(before);
    scratch.claude(list('D2'));
    expect(scratch.owner({ type: 'answerDecision', decision: 'D2', text: 'A file' })).toEqual(['answered D2: "A file"; may affect D3']);
  });

  test('takes a point that depends on a later one, or on the working assumptions', () => {
    scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage', dependsOn: ['D2', 'A'] }, { title: 'Format' }, { kind: 'assumptions' }] });

    expect(scratch.decision('D1').dependsOn).toEqual(['D2', 'A']);
  });

  test('stores what a point depends on as the list writes it, and refuses a point that depends on itself', () => {
    expect(() => scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage', dependsOn: ['d1'] }] })).toThrow(new BoardActionError('D1 cannot depend on itself'));
    scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage', dependsOn: [' d2', 'a'] }, { title: 'Format' }, { kind: 'assumptions' }] });

    expect(scratch.decision('D1').dependsOn).toEqual(['D2', 'A']);
  });

  test('is refused with two groups of working assumptions, and changes nothing', () => {
    scratch.claude({ type: 'addDecision', title: 'Early' });
    const before = structuredClone(scratch.board);

    expect(() => scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage' }, { kind: 'assumptions' }, { kind: 'assumptions', title: 'More' }] }))
      .toThrow(new BoardActionError('A already exists'));
    expect(scratch.board).toEqual(before);
  });

  test('is taken again once the last point is removed, and answers the request for it', () => {
    scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage' }] }, { type: 'removeDecision', decision: 'D1' });
    scratch.owner({ type: 'requestDecisionList' });
    scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Format' }] });

    expect(scratch.board).toMatchObject({ decisionListRequested: false, decisionsStarted: true, focusDecisionId: 'D2', decisions: [{ id: 'D2', state: 'open' }] });
  });

  test('without a point does not start deciding', () => {
    expect(scratch.send([{ type: 'proposeDecisions' }]).summaries).toEqual(['proposed 0 decision points and started deciding: ']);
    expect(scratch.board).toMatchObject({ decisionsStarted: false, focusDecisionId: null });
  });

  test('is refused once deciding has started, without a title and for an unknown kind', () => {
    expect(() => scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage' }, {}] })).toThrow(new BoardActionError('"title" must be a non-empty text'));
    expect(() => scratch.send([{ type: 'proposeDecisions', decisions: [{ title: 'Storage', kind: 'vague' }] }])).toThrow(new BoardActionError('Unknown decision kind "vague"'));
    scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage' }] });
    expect(() => scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Format' }] })).toThrow(new BoardActionError('Deciding has started; use addDecision or updateDecision'));
  });
});

describe('adding a point', () => {
  test('before deciding only proposes it, and starting opens it', () => {
    expect(scratch.claude({ type: 'addDecision', title: ' Storage ' })).toEqual(['added D1 "Storage"']);

    expect(scratch.board.decisions).toEqual([{
      id:                'D1',
      title:             'Storage',
      kind:              'raised',
      state:             'proposed',
      sourceIdeaIds:     [],
      whyItMatters:      '',
      buildsOn:          '',
      dependsOn:         [],
      facts:             [],
      options:           [],
      position:          '',
      positionOptionKey: null,
      flip:              '',
      waitingOn:         null,
      answer:            null,
      claudeReply:       null,
      outcome:           null,
      assumptions:       [],
      revision:          1,
    }]);
    scratch.claude({ type: 'addDecision', title: 'Format' }, { type: 'dropDecision', decision: 'D1' });
    expect(scratch.owner({ type: 'startDeciding' })).toEqual(['started deciding with 1 points']);
    expect(scratch.board).toMatchObject({ decisionsStarted: true, focusDecisionId: 'D2', decisions: [{ state: 'dropped' }, { state: 'open' }] });
  });

  test('while deciding opens it at once', () => {
    scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage' }] });
    scratch.claude({ type: 'addDecision', title: 'Format', kind: 'contested' });

    expect(scratch.decision('D2')).toMatchObject({ state: 'open', kind: 'contested' });
  });

  test('takes one group of working assumptions', () => {
    expect(scratch.claude({ type: 'addDecision', kind: 'assumptions', title: 'Taken for granted' })).toEqual(['added A "Taken for granted"']);
    expect(() => scratch.claude({ type: 'addDecision', kind: 'assumptions' })).toThrow(new BoardActionError('A already exists'));
  });

  test('is refused without a title', () => {
    expect(() => scratch.claude({ type: 'addDecision' })).toThrow(new BoardActionError('"title" must be a non-empty text'));
  });
});

describe('what a point holds', () => {
  beforeEach(() => void scratch.claude({ type: 'addIdea', label: 'Outcomes' }, { type: 'proposeDecisions', decisions: [{ title: 'Storage' }, { title: 'Format' }] }));

  test('is filled in by an update, which names the fields', () => {
    expect(scratch.claude({
      type:           'updateDecision',
      decision:       'd1 ',
      title:          'Where to store',
      kind:           'contested',
      sources:        ['outcomes'],
      whyItMatters:   ' It lasts ',
      buildsOn:       'Outcomes',
      dependsOn:      ['D2'],
      facts:          [{ text: ' Files are small ', source: 'Measured', verified: true }],
      options:        [{ key: '', label: 'A file', caseFor: 'Simple', caseAgainst: 'Slow', leadsTo: 'A format' }, { key: 'x', label: 'A database', author: 'owner', caseFor: '', caseAgainst: '', leadsTo: '' }],
      position:       'A file',
      positionOption: 'a',
      flip:           'Many users',
      illustration:   '<svg></svg>',
      claudeReply:    ' Fair ',
      assumptions:    [{ text: 'One user', reason: 'Said so' }, { text: 'One machine' }],
    })).toEqual([
      'updated D1 (title, kind, sources, whyItMatters, buildsOn, position, flip, illustration, dependsOn, facts, options, positionOption, claudeReply, assumptions): "Where to store"',
    ]);

    expect(scratch.decision('D1')).toMatchObject({
      title:             'Where to store',
      kind:              'contested',
      sourceIdeaIds:     ['outcomes'],
      whyItMatters:      'It lasts',
      dependsOn:         ['D2'],
      facts:             [{ text: 'Files are small', source: 'Measured', verified: true }],
      options:           [{ key: 'A', label: 'A file', author: 'claude', caseFor: 'Simple', caseAgainst: 'Slow', leadsTo: 'A format' }, { key: 'X', author: 'owner' }],
      positionOptionKey: 'A',
      illustration:      '<svg></svg>',
      claudeReply:       'Fair',
      assumptions:       [{ text: 'One user', reason: 'Said so', confirmed: false, pulledOut: false }, { text: 'One machine', reason: '' }],
      revision:          2,
    });
  });

  test('gets empty texts where a fact or an option says no more', () => {
    scratch.send([{ type: 'updateDecision', decision: 'D1', facts: [{ text: 'Files are small' }], options: [{ label: 'A file' }, { label: 'A database' }] }]);

    expect(scratch.decision('D1')).toMatchObject({
      facts:   [{ text: 'Files are small', source: '', verified: false }],
      options: [{ key: 'A', author: 'claude', caseFor: '', caseAgainst: '', leadsTo: '' }, { key: 'B' }],
    });
  });

  test('waits while a fact is checked, and opens when that is done', () => {
    expect(scratch.claude({ type: 'updateDecision', decision: 'D1', waitingOn: 'The size' })).toEqual(['updated D1 (waitingOn)']);
    expect(scratch.decision('D1')).toMatchObject({ state: 'waiting', waitingOn: 'The size' });
    scratch.claude({ type: 'updateDecision', decision: 'D1', waitingOn: null });
    expect(scratch.decision('D1')).toMatchObject({ state: 'open', waitingOn: null });
  });

  test('takes any state, and an update without a field changes nothing', () => {
    expect(scratch.claude({ type: 'updateDecision', decision: 'D1', state: 'decided', kind: 'redLine' })).toEqual(['updated D1 (kind, state decided)']);
    expect(scratch.decision('D1')).toMatchObject({ state: 'decided', kind: 'redLine' });
    expect(scratch.claude({ type: 'updateDecision', decision: 'D1' })).toEqual(['updated D1 (nothing)']);
  });

  test('is refused for a state, a kind and a dependsOn that do not exist, and stays as it was', () => {
    const before = structuredClone(scratch.board);
    const update = { type: 'updateDecision', decision: 'D1' };

    expect(() => scratch.send([{ ...update, title: 'Format', state: 'undecided' }])).toThrow(new BoardActionError('Unknown decision state "undecided"'));
    expect(() => scratch.send([{ ...update, kind: 'vague' }])).toThrow(new BoardActionError('Unknown decision kind "vague"'));
    expect(() => scratch.send([{ ...update, kind: null }])).toThrow(new BoardActionError('Unknown decision kind "null"'));
    expect(() => scratch.send([{ ...update, dependsOn: 'D2' }])).toThrow(new BoardActionError('"dependsOn" must be a list'));
    expect(() => scratch.send([{ ...update, dependsOn: [2] }])).toThrow(new BoardActionError('"dependsOn[0]" must be a text'));
    expect(() => scratch.send([{ ...update, dependsOn: null }])).toThrow(new BoardActionError('"dependsOn" must be a list'));
    expect(scratch.board).toEqual(before);
  });

  test('takes every state there is, and every kind of a numbered point', () => {
    for (const state of ['proposed', 'open', 'answered', 'waiting', 'toCheck', 'decided', 'dropped', 'parked'] as const) scratch.claude({ type: 'updateDecision', decision: 'D1', state });

    for (const kind of ['redLine', 'contested', 'raised'] as const) scratch.claude({ type: 'updateDecision', decision: 'D1', kind });
    expect(scratch.decision('D1')).toMatchObject({ state: 'parked', kind: 'raised' });
  });

  test('is refused for an unknown point, idea or option and for an empty text', () => {
    const update = { type: 'updateDecision', decision: 'D1' } as const;

    expect(() => scratch.claude({ ...update, decision: 'D9' })).toThrow(new BoardActionError('No decision D9'));
    expect(() => scratch.claude({ ...update, title: ' ' })).toThrow(new BoardActionError('"title" must be a non-empty text'));
    expect(() => scratch.claude({ ...update, sources: ['Missing'] })).toThrow(new BoardActionError('No idea matches "Missing"'));
    expect(() => scratch.claude({ ...update, positionOption: 'B' })).toThrow(new BoardActionError('D1 has no option B'));
    expect(() => scratch.send([{ ...update, facts: [{}] }])).toThrow(new BoardActionError('"fact text" must be a non-empty text'));
    expect(() => scratch.send([{ ...update, options: [{}] }])).toThrow(new BoardActionError('"option label" must be a non-empty text'));
    expect(() => scratch.send([{ ...update, assumptions: [{}] }])).toThrow(new BoardActionError('"assumption text" must be a non-empty text'));
  });
});

describe('leaving the list', () => {
  beforeEach(() => void scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage' }, { title: 'Format' }] }));

  test('a removed point is gone, and the focus moves to the next open one', () => {
    expect(scratch.claude({ type: 'removeDecision', decision: 'D1' })).toEqual(['removed D1 "Storage" from the list']);
    expect(scratch.board).toMatchObject({ focusDecisionId: 'D2', decisions: [{ id: 'D2' }], removals: [{ kind: 'decision', id: 'D1' }] });
    scratch.claude({ type: 'removeDecision', decision: 'D2' });
    expect(scratch.board.focusDecisionId).toBeNull();
  });

  test('the number of a removed point is not given out again, neither after an undo nor after a restart', () => {
    scratch.claude({ type: 'removeDecision', decision: 'D2' });
    expect(scratch.owner({ type: 'addDecision', title: 'Audience' })).toEqual(['added D3 "Audience"']);
    scratch.store.undo();
    scratch.reopen();

    expect(scratch.claude({ type: 'addDecision', title: 'Editor' })).toEqual(['added D4 "Editor"']);
  });

  test('a dropped and a parked point stay on it', () => {
    expect(scratch.owner({ type: 'dropDecision', decision: 'D1' }, { type: 'parkDecision', decision: 'D2' })).toEqual(['dropped D1 "Storage"', 'parked D2 "Format"']);
    expect(scratch.board.decisions.map((decision) => decision.state)).toEqual(['dropped', 'parked']);
  });

  test('a dropped and a parked point wait for no check any more', () => {
    scratch.claude({ type: 'updateDecision', decision: 'D2', dependsOn: ['D1'] }, { type: 'addDecision', title: 'Editor', dependsOn: ['D1'] });
    scratch.owner({ type: 'answerDecision', decision: 'D1', text: 'A file' });
    expect([scratch.decision('D2').awaitingRecheck, scratch.decision('D3').awaitingRecheck]).toEqual(['D1', 'D1']);
    scratch.owner({ type: 'dropDecision', decision: 'D2' }, { type: 'parkDecision', decision: 'D3' });

    expect([scratch.decision('D2').awaitingRecheck, scratch.decision('D3').awaitingRecheck]).toEqual([null, null]);
  });

  test('the point in focus can be chosen', () => {
    expect(scratch.owner({ type: 'focusDecision', decision: 'd2' })).toEqual(['focused D2 "Format"']);
    expect(scratch.board.focusDecisionId).toBe('D2');
    expect(scratch.store.canUndo()).toBe(false);
    expect(scratch.decision('D2').revision).toBe(1);
  });

  test('every action on a point is refused for one that does not exist', () => {
    for (const type of ['dropDecision', 'removeDecision', 'parkDecision', 'reopenDecision', 'focusDecision', 'answerDecision', 'decide', 'updateDecision']) {
      expect(() => scratch.send([{ type, decision: 'D9', outcome: 'Done', text: 'Yes' }])).toThrow(new BoardActionError('No decision D9'));
    }
  });
});

describe('undoing the start of deciding', () => {
  test('takes the board back to before it: the points, the focus and the phase', () => {
    scratch.claude({ type: 'addDecision', title: 'Storage' }, { type: 'addDecision', title: 'Format' }, { type: 'parkDecision', decision: 'D2' });
    scratch.owner({ type: 'startDeciding' }, { type: 'setPhase', phase: 'decide' });
    expect(scratch.board).toMatchObject({ decisionsStarted: true, focusDecisionId: 'D1', phase: 'decide' });
    scratch.store.undo();

    expect(scratch.board).toMatchObject({ decisionsStarted: false, focusDecisionId: null, phase: 'explore', decisions: [{ state: 'proposed' }, { state: 'parked' }] });
  });

  test('takes nothing back once a point was raised and settled since, so that a new list cannot wipe it', () => {
    scratch.claude({ type: 'addDecision', title: 'Storage' });
    scratch.owner({ type: 'startDeciding' });
    scratch.claude({ type: 'addDecision', title: 'Format' }, { type: 'decide', decision: 'D2', outcome: 'JSON' });

    expect(scratch.store.undo()).toMatchObject({ undone: false, keptIn: [], summaries: ['could not undo, because deciding went on since: started deciding with 1 points'] });
    expect(scratch.board).toMatchObject({ decisionsStarted: true, focusDecisionId: 'D1', decisions: [{ state: 'open' }, { state: 'decided' }] });
    expect(() => scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Audience' }] })).toThrow('Deciding has started');
  });

  test('takes back what else was in the request, also when deciding went on since', () => {
    scratch.claude({ type: 'addDecision', title: 'Storage' });
    scratch.owner({ type: 'addIdea', label: 'Outcomes' }, { type: 'startDeciding' });
    scratch.claude({ type: 'decide', decision: 'D1', outcome: 'A file' });

    expect(scratch.store.undo()).toMatchObject({
      undone: true, summaries: ['undid: added "Outcomes" (owner); started deciding with 1 points; kept the decisions, because deciding went on since'],
    });
    expect(scratch.board).toMatchObject({ ideas: [], decisionsStarted: true, decisions: [{ state: 'decided' }] });
  });

  test('works also when no point was waiting for it', () => {
    scratch.owner({ type: 'addIdea', label: 'Outcomes' });
    scratch.owner({ type: 'startDeciding' });
    expect(scratch.store.undo().summaries).toEqual(['undid: started deciding with 0 points']);

    expect(scratch.board).toMatchObject({ decisionsStarted: false, ideas: [{ id: 'outcomes' }] });
  });
});
