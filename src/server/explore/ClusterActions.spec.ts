import { afterEach, beforeEach, expect, test } from 'bun:test';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import { ScratchBoard } from '../testing/ScratchBoard.ts';

/** A cluster is found by its label, so grouping twice under one label fills one cluster. */

let scratch: ScratchBoard;

beforeEach(() => {
  scratch = new ScratchBoard();
  scratch.claude({ type: 'addIdea', label: 'Outcomes' }, { type: 'addIdea', label: 'Baseline' });
});

afterEach(() => scratch.remove());

test('grouping makes the cluster, and a next time adds to it', () => {
  expect(scratch.claude({ type: 'cluster', label: ' Measuring ', ideas: ['Outcomes'] })).toEqual(['grouped "Outcomes" as "Measuring"']);
  expect(scratch.board.clusters).toEqual([{ id: 'cluster-measuring', label: 'Measuring', folded: false, revision: 2 }]);
  expect(scratch.claude({ type: 'cluster', label: 'MEASURING', ideas: ['Baseline', 'Outcomes'] })).toEqual(['grouped "Baseline", "Outcomes" as "Measuring"']);
  expect(scratch.board.clusters).toHaveLength(1);
  expect(scratch.board.clusters[0]?.revision).toBe(2);
  expect(scratch.board.ideas.map((idea) => idea.clusterId)).toEqual(['cluster-measuring', 'cluster-measuring']);
});

test('grouping by the id of a cluster adds to that one', () => {
  scratch.claude({ type: 'cluster', label: 'Measuring', ideas: ['Outcomes'] });

  expect(scratch.claude({ type: 'cluster', label: 'cluster-measuring', ideas: ['Baseline'] })).toEqual(['grouped "Baseline" as "Measuring"']);
  expect(scratch.board).toMatchObject({ clusters: [{ label: 'Measuring' }], ideas: [{ clusterId: 'cluster-measuring' }, { clusterId: 'cluster-measuring' }] });
  expect(scratch.board.clusters).toHaveLength(1);
});

test('two labels with one slug are two clusters, and a cluster may be empty', () => {
  expect(scratch.send([{ type: 'cluster', label: 'Phase A' }, { type: 'cluster', label: 'Phase: A' }]).summaries).toEqual(['grouped nothing as "Phase A"', 'grouped nothing as "Phase: A"']);
  expect(scratch.board.clusters.map((cluster) => cluster.id)).toEqual(['cluster-phase-a', 'cluster-phase-a-2']);
});

test('grouping is refused without a label and for an unknown idea', () => {
  expect(() => scratch.claude({ type: 'cluster', label: '', ideas: [] })).toThrow(new BoardActionError('"label" must be a non-empty text'));
  expect(() => scratch.claude({ type: 'cluster', label: '   ', ideas: ['Outcomes'] })).toThrow(new BoardActionError('"label" must be a non-empty text'));
  expect(() => scratch.claude({ type: 'cluster', label: 'Measuring', ideas: ['Missing'] })).toThrow(new BoardActionError('No idea matches "Missing"'));
  expect(scratch.board.clusters).toEqual([]);
});

test('a cluster folds and opens, by its id or its label', () => {
  scratch.claude({ type: 'cluster', label: 'Measuring', ideas: ['Outcomes'] });

  expect(scratch.owner({ type: 'foldCluster', cluster: 'measuring', folded: true })).toEqual(['folded the cluster "Measuring"']);
  expect(scratch.board.clusters[0]).toMatchObject({ folded: true, revision: 3 });
  expect(scratch.owner({ type: 'foldCluster', cluster: 'cluster-measuring', folded: false })).toEqual(['opened the cluster "Measuring"']);
  expect(() => scratch.owner({ type: 'foldCluster', cluster: 'Missing', folded: true })).toThrow(new BoardActionError('No cluster matches "Missing"'));
});

test('removing a cluster leaves its ideas, and its undo groups them again', () => {
  scratch.claude({ type: 'cluster', label: 'Measuring', ideas: ['Outcomes'] });

  expect(scratch.owner({ type: 'removeCluster', cluster: 'Measuring' })).toEqual(['ungrouped the cluster "Measuring"']);
  expect(scratch.board).toMatchObject({ clusters: [], ideas: [{ clusterId: null, revision: 3 }, { clusterId: null, revision: 1 }] });
  scratch.store.undo();
  expect(scratch.board).toMatchObject({ clusters: [{ id: 'cluster-measuring' }], ideas: [{ clusterId: 'cluster-measuring' }, { clusterId: null }] });
  expect(() => scratch.owner({ type: 'removeCluster', cluster: 'Missing' })).toThrow(new BoardActionError('No cluster matches "Missing"'));
});
