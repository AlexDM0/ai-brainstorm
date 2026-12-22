import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { ScratchBoard } from '../testing/ScratchBoard.ts';

/** Research, decisions and undo go by id, so a new idea or cluster with the id of a removed one would take over what belonged to that. */

let scratch: ScratchBoard;

beforeEach(() => {
  scratch = new ScratchBoard();
});

afterEach(() => scratch.remove());

/** The board keeps the last 500 removals. */
function pushOutOlderRemovals(): void {
  const labels = Array.from({ length: 501 }, (_, index) => `Filler ${index}`);
  scratch.claude(...labels.map((label) => ({ type: 'addIdea', label }) as const));
  scratch.claude(...labels.map((idea) => ({ type: 'removeIdea', idea }) as const));
}

describe('a new idea', () => {
  test('gets neither the id nor the research and points of a removed one, and stays whole when the removal is undone', () => {
    scratch.claude({ type: 'addIdea', label: 'Cost', source: 'Said first' });
    scratch.claude({ type: 'addResearch', question: 'What is usual?', ideas: ['Cost'] }, { type: 'addDecision', title: 'Budget', sources: ['Cost'] });
    scratch.owner({ type: 'removeIdea', idea: 'Cost' });
    scratch.claude({ type: 'addIdea', label: 'COST!' });

    expect(scratch.idea('cost-2')).toMatchObject({ label: 'COST!', source: undefined });
    expect(scratch.research('R1').ideaIds).toEqual(['cost']);
    expect(scratch.decision('D1').sourceIdeaIds).toEqual(['cost']);

    expect(scratch.store.undo()).toMatchObject({ undone: true, keptIn: [] });
    expect(scratch.board.ideas).toMatchObject([{ id: 'cost-2', label: 'COST!' }, { id: 'cost', label: 'Cost', source: 'Said first' }]);
  });

  test('gets another id than one removed in the same request, merged away, or taken off by an undo', () => {
    scratch.claude({ type: 'addIdea', label: 'Cost' }, { type: 'removeIdea', idea: 'Cost' }, { type: 'addIdea', label: 'Cost' });
    scratch.claude({ type: 'addIdea', label: 'Scope' }, { type: 'merge', keep: 'Scope', absorb: 'Cost' }, { type: 'addIdea', label: 'Cost' });
    scratch.owner({ type: 'addIdea', label: 'Report' });
    scratch.store.undo();
    scratch.owner({ type: 'addIdea', label: 'Report' });

    expect(scratch.board.ideas.map(({ id }) => id)).toEqual(['scope', 'cost-3', 'report-2']);
  });

  test('gets another id also when the removal is no longer listed, and after a restart', () => {
    scratch.claude({ type: 'addIdea', label: 'Cost' });
    scratch.claude({ type: 'removeIdea', idea: 'Cost' });
    pushOutOlderRemovals();
    expect(scratch.board.removals.some(({ id }) => id === 'cost')).toBe(false);
    scratch.reopen();
    scratch.claude({ type: 'addIdea', label: 'Cost' });

    expect(scratch.board.ideas.map(({ id }) => id)).toEqual(['cost-2']);
  });

  test('gets another id than one that only research or a point still names, on a board from before the ids were kept', () => {
    scratch.writeFile(JSON.stringify({
      revision: 12, topic: 'Example topic', research: [{ id: 'R1', question: 'What is usual?', ideaIds: ['cost'] }], decisions: [{ id: 'D1', title: 'Scope', sourceIdeaIds: ['scope'] }],
    }));
    scratch.reopen();
    scratch.claude({ type: 'addIdea', label: 'Cost' }, { type: 'addIdea', label: 'Scope' });

    expect(scratch.board.ideas.map(({ id }) => id)).toEqual(['cost-2', 'scope-2']);
  });
});

describe('a new cluster', () => {
  test('gets no id of a removed one, so an undo puts no idea in it', () => {
    scratch.claude({ type: 'addIdea', label: 'Cost', cluster: 'Phase A' });
    scratch.owner({ type: 'cluster', label: 'Phase B', ideas: ['Cost'] });
    scratch.claude({ type: 'removeCluster', cluster: 'Phase A' }, { type: 'cluster', label: 'Phase: A', ideas: [] });
    expect(scratch.board.clusters.map(({ id }) => id)).toEqual(['cluster-phase-b', 'cluster-phase-a-2']);
    scratch.store.undo();

    expect(scratch.idea('cost').clusterId).toBe('cluster-phase-b');
  });
});
