import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import { ScratchBoard } from '../testing/ScratchBoard.ts';

/** What each action on an idea does and says, and which requests it refuses. The sentences are pinned: Claude reads them. */

let scratch: ScratchBoard;

beforeEach(() => {
  scratch = new ScratchBoard();
});

afterEach(() => scratch.remove());

describe('adding an idea', () => {
  test('puts it on the board, in the name of the one who asked', () => {
    expect(scratch.owner({ type: 'addIdea', label: '  Reuse rate ' })).toEqual(['added "Reuse rate" (owner)']);

    expect(scratch.board.ideas).toEqual([{
      id:                'reuse-rate',
      label:             'Reuse rate',
      author:            'owner',
      place:             'board',
      pinned:            false,
      clusterId:         null,
      proposedCutReason: null,
      cutObjection:      null,
      previousLabel:     null,
      rank:              undefined,
      source:            undefined,
      reason:            undefined,
      revision:          1,
    }]);
  });

  test('can name its author, where it came from and why', () => {
    expect(scratch.claude({ type: 'addIdea', label: 'Reuse rate', author: 'owner', source: ' Said first ', reason: '   ' })).toEqual(['added "Reuse rate" (owner)']);
    expect(scratch.idea('reuse-rate')).toMatchObject({ author: 'owner', source: 'Said first' });
    expect(scratch.idea('reuse-rate').reason).toBeUndefined();
  });

  test('links it and groups it', () => {
    scratch.claude({ type: 'addIdea', label: 'Outcomes' }, { type: 'addIdea', label: 'Baseline', cluster: 'Measuring' });

    expect(scratch.claude({ type: 'addIdea', label: 'Reuse rate', buildsOn: ['outcomes'], pullsAgainst: ['BASELINE'], cluster: 'measuring' }))
      .toEqual(['added "Reuse rate" (claude), builds on "Outcomes", pulls against "Baseline"']);
    expect(scratch.links()).toEqual(['reuse-rate--builds-on--outcomes', 'reuse-rate--pulls-against--baseline']);
    expect(scratch.board.clusters).toEqual([{ id: 'cluster-measuring', label: 'Measuring', folded: false, revision: 1 }]);
    expect(scratch.idea('reuse-rate').clusterId).toBe('cluster-measuring');
  });

  test('groups it by the id of a cluster too, and not at all for a name of only spaces', () => {
    scratch.claude({ type: 'cluster', label: 'Measuring', ideas: [] });
    scratch.claude({ type: 'addIdea', label: 'Outcomes', cluster: 'cluster-measuring' }, { type: 'addIdea', label: 'Baseline', cluster: '   ' });

    expect(scratch.board).toMatchObject({ clusters: [{ id: 'cluster-measuring' }], ideas: [{ clusterId: 'cluster-measuring' }, { clusterId: null }] });
    expect(scratch.board.clusters).toHaveLength(1);
  });

  test('gives each idea an id of its own, also when the label holds no letter', () => {
    scratch.claude({ type: 'addIdea', label: 'Run A' }, { type: 'addIdea', label: 'Run: A!' }, { type: 'addIdea', label: 'run-a?' }, { type: 'addIdea', label: '???' });

    expect(scratch.board.ideas.map((idea) => idea.id)).toEqual(['run-a', 'run-a-2', 'run-a-3', 'idea']);
  });

  test('puts it last in the possibilities row, for "arrived" and for "possible"', () => {
    expect(scratch.claude({ type: 'addIdea', label: 'First', place: 'arrived' }, { type: 'addIdea', label: 'Second', place: 'possible', buildsOn: ['First'] }))
      .toEqual(['added "First" (claude) to the possibilities', 'added "Second" (claude) to the possibilities, builds on "First"']);
    expect(scratch.board.ideas).toMatchObject([{ place: 'arrived', rank: 1 }, { place: 'arrived', rank: 2 }]);
  });

  test('is refused for a label that is empty or taken', () => {
    scratch.claude({ type: 'addIdea', label: 'Outcomes', place: 'arrived' });

    expect(() => scratch.claude({ type: 'addIdea', label: ' ' })).toThrow(new BoardActionError('"label" must be a non-empty text'));
    expect(() => scratch.send([{ type: 'addIdea' }])).toThrow(new BoardActionError('"label" must be a non-empty text'));
    expect(() => scratch.claude({ type: 'addIdea', label: 'OUTCOMES ' })).toThrow(new BoardActionError('"OUTCOMES" already exists (id outcomes, possibilities)'));
  });

  test('is refused for a place that takes no new ideas, for an unknown idea and for a link to itself', () => {
    expect(() => scratch.send([{ type: 'addIdea', label: 'Outcomes', place: 'parked' }])).toThrow(new BoardActionError('A new idea goes to "board" or "possible"'));
    expect(() => scratch.claude({ type: 'addIdea', label: 'Outcomes', buildsOn: ['Baseline'] })).toThrow(new BoardActionError('No idea matches "Baseline"'));
    expect(() => scratch.claude({ type: 'addIdea', label: 'Outcomes', buildsOn: ['Outcomes'] })).toThrow(new BoardActionError('"Outcomes" cannot link to itself'));
  });

  test('is refused for a label that is a number', () => {
    expect(() => scratch.send([{ type: 'addIdea', label: 42 }])).toThrow(new BoardActionError('"label" must be a text'));
  });
});

describe('describing, pinning and renaming an idea', () => {
  beforeEach(() => void scratch.claude({ type: 'addIdea', label: 'Outcomes', source: 'Said first' }, { type: 'addIdea', label: 'Baseline' }));

  test('a description changes only the fields that are given, and an empty one clears its field', () => {
    expect(scratch.claude({ type: 'describeIdea', idea: 'outcomes', reason: ' It is measurable ' })).toEqual(['described "Outcomes"']);
    expect(scratch.idea('outcomes')).toMatchObject({ source: 'Said first', reason: 'It is measurable' });
    scratch.claude({ type: 'describeIdea', idea: 'outcomes', source: ' ' });
    expect(scratch.idea('outcomes').source).toBeUndefined();
  });

  test('a pin marks the idea as central', () => {
    expect(scratch.owner({ type: 'pin', idea: 'outcomes', pinned: true })).toEqual(['pinned "Outcomes" as central']);
    expect(scratch.idea('outcomes').pinned).toBe(true);
    expect(scratch.owner({ type: 'pin', idea: 'outcomes', pinned: false })).toEqual(['unpinned "Outcomes" as central']);
    expect(scratch.idea('outcomes').pinned).toBe(false);
  });

  test('a rename keeps the id and remembers the previous label', () => {
    expect(scratch.owner({ type: 'rename', idea: 'outcomes', label: ' Run outcomes ' })).toEqual(['renamed "Outcomes" to "Run outcomes"']);
    expect(scratch.idea('outcomes')).toMatchObject({ label: 'Run outcomes', previousLabel: 'Outcomes' });
    expect(scratch.owner({ type: 'rename', idea: 'outcomes', label: 'RUN OUTCOMES' })).toEqual(['renamed "Run outcomes" to "RUN OUTCOMES"']);
  });

  test('a rename is refused for a label that is empty or taken', () => {
    expect(() => scratch.owner({ type: 'rename', idea: 'outcomes', label: '' })).toThrow(new BoardActionError('"label" must be a non-empty text'));
    expect(() => scratch.owner({ type: 'rename', idea: 'outcomes', label: 'baseline' })).toThrow(new BoardActionError('"baseline" already exists (id baseline); merge instead'));
  });

  test('an id is found before a label that reads the same', () => {
    scratch.owner({ type: 'rename', idea: 'outcomes', label: 'Something else' }, { type: 'rename', idea: 'baseline', label: 'Outcomes' });

    expect(scratch.owner({ type: 'pin', idea: 'outcomes', pinned: true })).toEqual(['pinned "Something else" as central']);
    expect(scratch.owner({ type: 'pin', idea: 'Outcomes', pinned: true })).toEqual(['pinned "Outcomes" as central']);
  });
});

describe('merging two ideas', () => {
  test('moves the links, the pin and the cluster to the one that stays', () => {
    scratch.claude(
      { type: 'addIdea', label: 'Keep' },
      { type: 'addIdea', label: 'Absorb', cluster: 'Measuring', buildsOn: ['Keep'] },
      { type: 'addIdea', label: 'Below' },
      { type: 'addIdea', label: 'Above', pullsAgainst: ['Absorb'] },
      { type: 'link', from: 'Absorb', to: 'Below' },
      { type: 'pin', idea: 'Absorb', pinned: true },
    );

    expect(scratch.owner({ type: 'merge', keep: 'Keep', absorb: 'Absorb' })).toEqual(['merged "Absorb" into "Keep"']);
    expect(scratch.links()).toEqual(['above--pulls-against--keep', 'keep--builds-on--below']);
    expect(scratch.idea('keep')).toMatchObject({ pinned: true, clusterId: 'cluster-measuring' });
    expect(scratch.board.ideas.map((idea) => idea.id)).toEqual(['keep', 'below', 'above']);
    expect(scratch.board.removals).toMatchObject([
      { kind: 'idea', id: 'absorb' },
      { kind: 'link', id: 'absorb--builds-on--keep' },
      { kind: 'link', id: 'above--pulls-against--absorb' },
      { kind: 'link', id: 'absorb--builds-on--below' },
    ]);
  });

  test('keeps a link and a cluster that the one that stays already has', () => {
    scratch.claude(
      { type: 'addIdea', label: 'Other' },
      { type: 'addIdea', label: 'Keep', cluster: 'Measuring', pullsAgainst: ['Other'] },
      { type: 'addIdea', label: 'Absorb', cluster: 'Reporting', buildsOn: ['Other'] },
    );
    scratch.owner({ type: 'merge', keep: 'Keep', absorb: 'Absorb' });

    expect(scratch.links()).toEqual(['keep--pulls-against--other']);
    expect(scratch.idea('keep').clusterId).toBe('cluster-measuring');
  });

  test('is refused for an idea and itself, and is undone whole', () => {
    scratch.claude({ type: 'addIdea', label: 'Keep' }, { type: 'addIdea', label: 'Absorb' }, { type: 'addIdea', label: 'Above', buildsOn: ['Absorb'] });

    expect(() => scratch.owner({ type: 'merge', keep: 'Keep', absorb: 'keep' })).toThrow(new BoardActionError('An idea cannot merge into itself'));
    scratch.owner({ type: 'merge', keep: 'Keep', absorb: 'Absorb' });
    scratch.store.undo();
    expect(scratch.links()).toEqual(['above--builds-on--absorb']);
    expect(scratch.board.ideas.map((idea) => idea.id)).toEqual(['keep', 'above', 'absorb']);
  });
});

test('removing an idea removes its links with it', () => {
  scratch.claude({ type: 'addIdea', label: 'Outcomes' }, { type: 'addIdea', label: 'Baseline', buildsOn: ['Outcomes'] }, { type: 'addIdea', label: 'Reuse rate', buildsOn: ['Baseline'] });

  expect(scratch.owner({ type: 'removeIdea', idea: 'Outcomes' })).toEqual(['removed "Outcomes" entirely']);
  expect(scratch.links()).toEqual(['reuse-rate--builds-on--baseline']);
  expect(scratch.board.removals).toEqual([
    { kind: 'idea', id: 'outcomes', revision: 2 },
    { kind: 'link', id: 'baseline--builds-on--outcomes', revision: 2 },
  ]);
  expect(() => scratch.owner({ type: 'removeIdea', idea: 'Outcomes' })).toThrow(new BoardActionError('No idea matches "Outcomes"'));
});
