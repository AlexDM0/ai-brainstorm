import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { BoardActionError } from '../../transaction/BoardActionError.ts';
import { type RequestBody, ScratchBoard } from '../../testing/ScratchBoard.ts';
import type { JsonValue } from '../@types/FieldCheckTypes.ts';
import { readActionRequest } from './ActionRequest.ts';

/**
 * A request is JSON written by hand, so any field can hold anything. Whatever comes in, the answer is a refusal that says
 * what is wrong, or a change that is right; never a failure of the server.
 */

let scratch: ScratchBoard;

beforeEach(() => {
  scratch = new ScratchBoard();
  scratch.claude({ type: 'addIdea', label: 'Outcomes' }, { type: 'addIdea', label: 'Baseline', buildsOn: ['Outcomes'], cluster: 'Measuring' }, { type: 'addIdea', label: 'Survey', place: 'possible' });
  scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage', options: [{ key: 'A', label: 'A file', caseFor: '', caseAgainst: '', leadsTo: '' }] }, { kind: 'assumptions', assumptions: [{ text: 'One user' }] }] });
  scratch.claude({ type: 'setPlan', markdown: '# Plan' }, { type: 'addResearch', question: 'What is usual?' }, { type: 'proposeCut', idea: 'Outcomes', reason: 'Too much' });
  scratch.owner({ type: 'commentOnPlan', blockIndex: 0, excerpt: 'Plan', text: 'Shorter' }, { type: 'startModelling' });
  scratch.claude({ type: 'proposeSketchChange', sketch: 'Sketch 1', source: 'type A = 1', basedOn: scratch.board.sketches[0]?.revision ?? 0, result: 'Added A' });
});

afterEach(() => scratch.remove());

/** Every action with all its fields, as docs/reference.md and the skill describe them. */
function everyAction(): RequestBody[] {
  const sketch = { sketch: 'Sketch 1', basedOn: scratch.board.sketches[0]?.revision ?? 0 };

  const content = {
    title:          'Format',
    kind:           'redLine',
    sources:        ['Outcomes'],
    whyItMatters:   'It lasts',
    buildsOn:       'Outcomes',
    dependsOn:      ['D1'],
    facts:          [{ text: 'Files are small', source: 'Measured', verified: true }],
    options:        [{ key: 'A', label: 'JSON', author: 'owner', caseFor: 'Simple', caseAgainst: 'Slow', leadsTo: 'A format' }],
    position:       'JSON',
    positionOption: 'A',
    flip:           'Many users',
    illustration:   '<svg></svg>',
    waitingOn:      'The size',
    claudeReply:    'Fair',
    assumptions:    [{ text: 'One user', reason: 'Said so' }],
  };

  return [
    { type: 'setTopic', topic: 'Another topic' },
    { type: 'addIdea', label: 'Reuse rate', author: 'owner', place: 'possible', buildsOn: ['Outcomes'], pullsAgainst: ['Baseline'], cluster: 'Measuring', source: 'Said first', reason: 'It is measurable' },
    { type: 'link', from: 'Outcomes', to: 'Baseline', kind: 'alternativeTo' },
    { type: 'rankPossibilities', ideas: ['Survey'] },
    { type: 'describeIdea', idea: 'Outcomes', source: 'Said first', reason: 'It is measurable' },
    { type: 'unlink', from: 'Outcomes', to: 'Baseline' },
    { type: 'move', idea: 'Outcomes', to: 'parked' },
    { type: 'pin', idea: 'Outcomes', pinned: true },
    { type: 'rename', idea: 'Outcomes', label: 'Run outcomes' },
    { type: 'merge', keep: 'Outcomes', absorb: 'Baseline' },
    { type: 'proposeCut', idea: 'Outcomes', reason: 'Too much' },
    { type: 'answerProposedCut', idea: 'Outcomes', accept: true },
    { type: 'setCutObjection', idea: 'Outcomes', reason: 'Others need it' },
    { type: 'cluster', label: 'Reporting', ideas: ['Outcomes'] },
    { type: 'foldCluster', cluster: 'Measuring', folded: true },
    { type: 'removeCluster', cluster: 'Measuring' },
    { type: 'removeIdea', idea: 'Outcomes' },
    { type: 'setPhase', phase: 'decide' },
    { type: 'proposeDecisions', decisions: [{ ...content, dependsOn: ['D3'] }, { title: 'Editor' }] },
    { type: 'addDecision', ...content },
    { type: 'updateDecision', decision: 'D1', state: 'open', ...content, dependsOn: ['A'] },
    { type: 'dropDecision', decision: 'D1' },
    { type: 'removeDecision', decision: 'D1' },
    { type: 'confirmCurrent', decisions: ['D1'] },
    { type: 'startDeciding' },
    { type: 'requestDecisionList', openPoints: ['Goals · Goal.text'] },
    { type: 'startModelling' },
    { type: 'addSketch', name: 'Goals', source: 'type B = 1' },
    { type: 'renameSketch', sketch: 'Sketch 1', name: 'Goals' },
    { type: 'duplicateSketch', sketch: 'Sketch 1' },
    { type: 'removeSketch', sketch: 'Sketch 1' },
    { type: 'editSketch', ...sketch, source: 'type A = 2', editId: 'edit-1', follows: ['edit-0'] },
    { type: 'sayAboutSketch', sketch: 'Sketch 1', said: 'Add B', about: 'A' },
    { type: 'proposeSketchChange', ...sketch, source: 'type A = 3', result: 'Changed A' },
    { type: 'keepSketchChange', change: 'M1' },
    { type: 'undoSketchChange', change: 'M1' },
    { type: 'requestPlan' },
    { type: 'setPlanProgress', step: 'Drafting' },
    { type: 'commentOnPlan', blockIndex: 1, excerpt: 'Plan', text: 'Longer' },
    { type: 'resolvePlanComment', comment: 'C1' },
    { type: 'focusDecision', decision: 'D1' },
    { type: 'answerDecision', decision: 'D1', option: 'A', text: 'For now' },
    { type: 'decide', decision: 'D1', outcome: 'A file', option: 'A' },
    { type: 'parkDecision', decision: 'D1' },
    { type: 'reopenDecision', decision: 'D1' },
    { type: 'confirmAssumptions', assumptions: [{ index: 0, text: 'One user' }] },
    { type: 'pullOutAssumption', index: 0, text: 'One user' },
    { type: 'setPlan', markdown: '# Short plan', updatedNote: 'Shorter' },
    { type: 'endSession', choice: 'Build it' },
    { type: 'requestResearch', idea: 'Outcomes', question: 'What is new?' },
    { type: 'addResearch', question: 'What is new?', title: 'New', ideas: ['Outcomes'], decisions: ['D1'] },
    { type: 'completeResearch', research: 'R1', summary: 'A file', title: 'Usual', body: '# Findings', sources: [{ title: 'Example', url: 'https://example.com' }] },
    { type: 'attachResearch', research: 'R1', ideas: ['Outcomes'], decisions: ['D1'] },
    { type: 'startReview', target: 'R1' },
    { type: 'completeReview', target: 'plan', verdict: 'holds', notes: 'Fine' },
  ];
}

const WRONG_VALUES: JsonValue[] = [null, 5, true, 'x', '', {}, [], [null], [5], ['x'], [{}], [{ text: 5 }], [{ label: 5 }], [{ title: 5 }], ['length'], -1, 1.5];

/** Every way to put a wrong value in one field of the action, also in the lists and objects that it holds. */
function withWrongValues(value: JsonValue): JsonValue[] {
  const inside: JsonValue[] = [];

  if (Array.isArray(value)) {
    for (const [index, item] of value.entries()) inside.push(...withWrongValues(item).map((wrong) => value.map((kept, position) => (position === index ? wrong : kept))));
  } else if (value instanceof Object) {
    for (const [field, item] of Object.entries(value)) {
      const others = Object.fromEntries(Object.entries(value).filter(([name]) => name !== field));
      inside.push(others, ...withWrongValues(item).map((wrong) => ({ ...value, [field]: wrong })));
    }
  }

  return [...WRONG_VALUES, ...inside];
}

/** Sends a request on a store of its own; tells if it was taken. */
function isTaken(body: JsonValue): boolean {
  const before = structuredClone(scratch.board);

  try {
    const { actions, actor } = readActionRequest(structuredClone(body));
    scratch.store.apply(actions, actor);

    return true;
  } catch (error) {
    if (!(error instanceof BoardActionError)) throw new Error(`${JSON.stringify(body)} fails: ${String(error)}`, { cause: error });
    expect(scratch.board).toEqual(before);

    return false;
  }
}

describe('every action', () => {
  test('is taken as the documentation describes it', () => {
    const start = scratch.readFile();

    for (const action of everyAction()) {
      scratch.writeFile(action.type === 'proposeDecisions' ? start.replace('"decisionsStarted": true', '"decisionsStarted": false') : start);
      scratch.reopen();
      expect({ action: action.type, isTaken: isTaken([action]) }).toEqual({ action: action.type, isTaken: true });
    }
  });

  test('is refused or taken with any wrong value in any field, and what it leaves opens again', () => {
    const start = scratch.readFile();

    for (const action of everyAction()) {
      const startText = action.type === 'proposeDecisions' ? start.replace('"decisionsStarted": true', '"decisionsStarted": false') : start;
      scratch.writeFile(startText);
      scratch.reopen();

      for (const body of withWrongValues(action)) {
        if (!isTaken([body])) continue;
        const saved = JSON.parse(scratch.readFile());
        expect(JSON.parse(JSON.stringify(scratch.reopen().current()))).toEqual(saved);
        scratch.writeFile(startText);
        scratch.reopen();
      }
    }
  });
});

test('no action takes a list where one value belongs', () => {
  for (const action of everyAction()) {
    for (const [field, value] of Object.entries(action)) {
      if (value instanceof Object) continue;
      expect({ action: action.type, field, isTaken: isTaken([{ ...action, [field]: [value] }]) }).toEqual({ action: action.type, field, isTaken: false });
    }
  }
});

describe('a value of the wrong type', () => {
  const refusals: [RequestBody, string][] = [
    [{ type: 'addIdea', label: 'Reuse rate', source: 5 }, '"source" must be a text'],
    [{ type: 'addIdea', label: 'Reuse rate', author: 'someone' }, '"author" must be one of "owner", "claude"'],
    [{ type: 'addIdea', label: 'Reuse rate', buildsOn: 'Outcomes' }, '"buildsOn" must be a list'],
    [{ type: 'describeIdea', idea: 'Outcomes', reason: null }, '"reason" must be a text'],
    [{ type: 'pin', idea: 'Outcomes', pinned: 'false' }, '"pinned" must be true or false'],
    [{ type: 'addDecision', title: 'Format', options: [{ label: 'JSON', caseFor: 1 }] }, '"options[0].caseFor" must be a text'],
    [{ type: 'updateDecision', decision: 'D1', facts: [{ text: 'Files are small', verified: 'no' }] }, '"facts[0].verified" must be true or false'],
    [{ type: 'updateDecision', decision: 'D1', flip: null }, '"flip" must be a text'],
    [{ type: 'commentOnPlan', blockIndex: 'first', excerpt: 'Plan', text: 'Shorter' }, '"blockIndex" must be a number'],
    [{ type: 'confirmAssumptions', assumptions: [{ index: 'length', text: 'One user' }] }, '"assumptions[0].index" must be a number'],
    [{ type: 'pullOutAssumption', index: 0, text: 5 }, '"text" must be a text'],
    [{ type: 'completeResearch', research: 'R1', summary: 'A file', sources: [null] }, '"sources[0]" must be an object'],
  ];

  test('is refused by the name of its field', () => {
    for (const [body, sentence] of refusals) expect(() => scratch.send([body])).toThrow(new BoardActionError(sentence));
  });

  test('refuses the whole list, also the actions before it', () => {
    const before = structuredClone(scratch.board);

    expect(() => scratch.send([{ type: 'addIdea', label: 'Reuse rate' }, { type: 'addIdea', label: 5 }])).toThrow(BoardActionError);
    expect(scratch.board).toEqual(before);
  });
});

describe('the body', () => {
  test('is one action, a list, or an object that names the sender', () => {
    const action = { type: 'requestPlan' } as const;

    expect(readActionRequest(action)).toEqual({ actor: 'claude', actions: [action] });
    expect(readActionRequest([action])).toEqual({ actor: 'claude', actions: [action] });
    expect(readActionRequest({ actor: 'owner', actions: [action] })).toEqual({ actor: 'owner', actions: [action] });
    expect(readActionRequest({ actor: 'someone', actions: [] })).toEqual({ actor: 'claude', actions: [] });
  });

  test('is refused when it is none of these', () => {
    for (const body of [null, 5, 'requestPlan', true]) expect(() => readActionRequest(body)).toThrow(new BoardActionError('The body must be an action, a list of actions, or an object with "actions"'));
    expect(() => readActionRequest({ actions: null })).toThrow(new BoardActionError('"actions" must be a list'));
    expect(() => readActionRequest([{ type: 'requestPlan' }, null])).toThrow(new BoardActionError('"actions[1]" must be an object'));
  });

  test('with an action that does not exist keeps its own refusal', () => {
    for (const [body, type] of [[{}, 'undefined'], [{ type: 'explode' }, 'explode'], [{ type: 'toString' }, 'toString'], [{ type: 5 }, '5'], [{ type: ['editSketch'] }, 'editSketch']] as const) {
      expect(() => {
        const { actions, actor } = readActionRequest(structuredClone<JsonValue>(JSON.parse(JSON.stringify(body))));
        scratch.store.apply(actions, actor);
      }).toThrow(new BoardActionError(`Unknown action type "${type}"`));
    }
  });
});
