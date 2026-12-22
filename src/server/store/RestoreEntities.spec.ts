import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { ScratchBoard } from '../testing/ScratchBoard.ts';

/** What Claude did after the action decides what an undo can still take back; each case here once left a broken board or lost work. */

let scratch: ScratchBoard;

beforeEach(() => {
  scratch = new ScratchBoard();
  scratch.claude({ type: 'addIdea', label: 'Base' }, { type: 'addIdea', label: 'Report', buildsOn: ['Base'] });
});

afterEach(() => scratch.remove());

const labels = () => scratch.board.ideas.map((idea) => idea.label);

describe('a removed idea', () => {
  test('comes back without its link to an idea that Claude removed since, and can then be merged', () => {
    scratch.owner({ type: 'removeIdea', idea: 'Report' });
    scratch.claude({ type: 'removeIdea', idea: 'Base' }, { type: 'addIdea', label: 'Other' });

    expect(scratch.store.undo()).toMatchObject({ undone: true, keptIn: ['Report – base'] });
    expect(scratch.links()).toEqual([]);
    scratch.claude({ type: 'merge', keep: 'Other', absorb: 'Report' });
    expect(labels()).toEqual(['Other']);
  });

  test('comes back outside a cluster that is gone since', () => {
    scratch.claude({ type: 'cluster', label: 'Group', ideas: ['Report'] });
    scratch.owner({ type: 'removeIdea', idea: 'Report' });
    scratch.claude({ type: 'removeCluster', cluster: 'Group' });

    expect(scratch.store.undo()).toMatchObject({ undone: true, keptIn: ['Report'] });
    expect(scratch.idea('report').clusterId).toBeNull();
  });

  test('stays away when Claude added it again, or gave its name to another', () => {
    scratch.owner({ type: 'removeIdea', idea: 'Report' });
    scratch.claude({ type: 'addIdea', label: 'Report', reason: 'Asked for again' });
    expect(scratch.store.undo()).toMatchObject({ undone: false, keptIn: ['Report'] });
    expect(scratch.idea('report-2').reason).toBe('Asked for again');

    scratch.owner({ type: 'removeIdea', idea: 'Base' });
    scratch.claude({ type: 'rename', idea: 'Report', label: 'base' });
    expect(scratch.store.undo()).toMatchObject({ undone: false, summaries: [expect.stringContaining('another has the name "Base" now')] });
    expect(labels()).toEqual(['base']);
  });

  test('comes back when Claude added a new one with its name and merged that into another', () => {
    scratch.owner({ type: 'removeIdea', idea: 'Report' });
    scratch.claude({ type: 'addIdea', label: 'Report' }, { type: 'addIdea', label: 'Other' });
    scratch.claude({ type: 'merge', keep: 'Other', absorb: 'Report' });

    expect(scratch.store.undo().undone).toBe(true);
    expect(labels()).toEqual(['Base', 'Other', 'Report']);
  });

  test('stays away when the possibilities row filled up since', () => {
    scratch.claude(...Array.from({ length: 10 }, (_, index) => ({ type: 'addIdea', label: `Possible ${index}`, place: 'possible' }) as const));
    scratch.owner({ type: 'removeIdea', idea: 'Possible 0' });
    scratch.claude({ type: 'addIdea', label: 'Newer', place: 'possible' });

    expect(scratch.store.undo()).toMatchObject({ undone: false, keptIn: ['Possible 0'], summaries: [expect.stringContaining('the possibilities row has no room for "Possible 0"')] });
    expect(scratch.board.ideas.filter((idea) => idea.place === 'arrived')).toHaveLength(10);
  });
});

describe('a merge', () => {
  test('is undone beside what Claude did to the idea that was kept', () => {
    scratch.claude({ type: 'addIdea', label: 'Keep' });
    scratch.owner({ type: 'merge', keep: 'Keep', absorb: 'Report' });
    scratch.claude({ type: 'describeIdea', idea: 'Keep', reason: 'It pays' });
    scratch.store.undo();

    expect(labels()).toEqual(['Base', 'Keep', 'Report']);
    expect(scratch.idea('keep').reason).toBe('It pays');
    expect(scratch.links()).toEqual(['report--builds-on--base']);
  });

  test('keeps the links it moved when the other idea cannot come back', () => {
    scratch.claude({ type: 'addIdea', label: 'Keep' });
    scratch.owner({ type: 'merge', keep: 'Keep', absorb: 'Report' });
    scratch.claude({ type: 'rename', idea: 'Keep', label: 'Report' });

    expect(scratch.store.undo().undone).toBe(false);
    expect(scratch.links()).toEqual(['keep--builds-on--base']);
  });
});

describe('an idea that was only changed', () => {
  test('does not return when Claude merged it away since', () => {
    scratch.owner({ type: 'pin', idea: 'Report', pinned: true });
    scratch.claude({ type: 'merge', keep: 'Base', absorb: 'Report' });

    expect(scratch.store.undo()).toMatchObject({ undone: false, keptIn: ['Report'] });
    expect(labels()).toEqual(['Base']);
  });

  test('keeps its new name when another took the old one', () => {
    scratch.owner({ type: 'rename', idea: 'Report', label: 'Summary' });
    scratch.claude({ type: 'addIdea', label: 'report' });

    expect(scratch.store.undo()).toMatchObject({ undone: false, keptIn: ['Report'] });
    expect(labels()).toEqual(['Base', 'Summary', 'report']);
  });

  test('gets its name back when two names were swapped in one action', () => {
    scratch.owner({ type: 'rename', idea: 'Report', label: 'Spare' }, { type: 'rename', idea: 'Base', label: 'Report' }, { type: 'rename', idea: 'Spare', label: 'Base' });
    expect(scratch.store.undo()).toMatchObject({ undone: true, keptIn: [] });

    expect(labels()).toEqual(['Base', 'Report']);
  });

  test('does not go back to a possibilities row that filled up since', () => {
    scratch.claude(...Array.from({ length: 10 }, (_, index) => ({ type: 'addIdea', label: `Possible ${index}`, place: 'possible' }) as const));
    scratch.owner({ type: 'move', idea: 'Possible 0', to: 'board' });
    scratch.claude({ type: 'addIdea', label: 'Newer', place: 'possible' });

    expect(scratch.store.undo().undone).toBe(false);
    expect(scratch.idea('possible-0').place).toBe('board');
  });

  test('gets no pin back while it is parked', () => {
    scratch.claude({ type: 'pin', idea: 'Report', pinned: true });
    scratch.owner({ type: 'pin', idea: 'Report', pinned: false });
    scratch.claude({ type: 'move', idea: 'Report', to: 'parked' });

    expect(scratch.store.undo().undone).toBe(false);
    expect(scratch.idea('report')).toMatchObject({ place: 'parked', pinned: false });
  });

  test('stays out of a cluster that is gone since', () => {
    scratch.claude({ type: 'cluster', label: 'First', ideas: ['Report'] });
    scratch.owner({ type: 'cluster', label: 'Second', ideas: ['Report'] });
    scratch.claude({ type: 'removeCluster', cluster: 'First' });
    scratch.store.undo();

    expect(scratch.board.clusters.map((cluster) => cluster.label)).toEqual(['Second']);
    expect(scratch.idea('report').clusterId).toBe('cluster-second');
  });
});

describe('an idea, cluster or link that was added', () => {
  test('stays when Claude built on it since, with the links it came with', () => {
    scratch.owner({ type: 'addIdea', label: 'New', buildsOn: ['Base'] });
    scratch.claude({ type: 'addIdea', label: 'Newer', buildsOn: ['New'] });

    expect(scratch.store.undo()).toMatchObject({ undone: false, keptIn: ['New'] });
    expect(scratch.links()).toEqual(['report--builds-on--base', 'new--builds-on--base', 'newer--builds-on--new']);
  });

  test('is taken off when Claude only ranked the row that it is in', () => {
    scratch.owner({ type: 'addIdea', label: 'New', place: 'possible' });
    scratch.claude({ type: 'addIdea', label: 'Newer', place: 'possible' }, { type: 'rankPossibilities', ideas: ['Newer', 'New'] });

    expect(scratch.store.undo()).toMatchObject({ undone: true, keptIn: [] });
    expect(labels()).toEqual(['Base', 'Report', 'Newer']);
  });

  test('stays as a cluster for the idea that Claude put in it', () => {
    scratch.owner({ type: 'cluster', label: 'Group', ideas: ['Report'] });
    scratch.claude({ type: 'cluster', label: 'Group', ideas: ['Base'] });

    expect(scratch.store.undo()).toMatchObject({ undone: true, keptIn: ['Group'] });
    expect(scratch.board).toMatchObject({ clusters: [{ label: 'Group' }], ideas: [{ clusterId: 'cluster-group' }, { clusterId: null }] });
  });

  test('gives no second link to a pair that Claude linked in another way', () => {
    scratch.owner({ type: 'unlink', from: 'Report', to: 'Base' });
    scratch.claude({ type: 'link', from: 'Base', to: 'Report', kind: 'pullsAgainst' });

    expect(scratch.store.undo()).toMatchObject({ undone: false, keptIn: ['Report – Base'] });
    expect(scratch.links()).toEqual(['base--pulls-against--report']);
  });
});

describe('what Claude did since with the same things', () => {
  test('keeps its link when User had made and removed the same one before', () => {
    scratch.claude({ type: 'addIdea', label: 'Other' });
    scratch.owner({ type: 'link', from: 'Report', to: 'Other' });
    scratch.owner({ type: 'unlink', from: 'Report', to: 'Other' });
    scratch.claude({ type: 'link', from: 'Report', to: 'Other' });

    expect(scratch.store.undo()).toMatchObject({ undone: false, keptIn: ['Report – Other'] });
    expect(scratch.store.undo()).toMatchObject({ undone: false, keptIn: ['Report – Other'] });
    expect(scratch.links()).toEqual(['report--builds-on--base', 'report--builds-on--other']);
  });

  test('gives no link back to a pair that Claude unlinked', () => {
    scratch.owner({ type: 'link', from: 'Report', to: 'Base', kind: 'pullsAgainst' });
    scratch.claude({ type: 'unlink', from: 'Report', to: 'Base' });

    expect(scratch.store.undo()).toMatchObject({ undone: false, keptIn: ['Report – Base'] });
    expect(scratch.links()).toEqual([]);
  });

  test('keeps the order of the possibilities as a whole', () => {
    scratch.claude(...['One', 'Two', 'Three'].map((label) => ({ type: 'addIdea', label, place: 'possible' }) as const));
    scratch.owner({ type: 'rankPossibilities', ideas: ['Two', 'One', 'Three'] });
    scratch.claude({ type: 'rankPossibilities', ideas: ['Two', 'Three', 'One'] });

    expect(scratch.store.undo().undone).toBe(false);
    expect(['two', 'three', 'one'].map((id) => scratch.idea(id).rank)).toEqual([1, 2, 3]);
  });

  test('keeps the idea and the point that Claude attached research to', () => {
    scratch.owner({ type: 'addIdea', label: 'New' });
    scratch.claude({ type: 'addResearch', question: 'Is it new?', ideas: ['New'] });
    expect(scratch.store.undo()).toMatchObject({ undone: false, keptIn: ['New'] });

    scratch.owner({ type: 'addDecision', title: 'Storage' });
    scratch.claude({ type: 'attachResearch', research: 'R1', decisions: ['D1'] });
    expect(scratch.store.undo()).toMatchObject({ undone: false, keptIn: ['D1'] });
  });

  test('keeps the idea that a point of Claude comes from', () => {
    scratch.owner({ type: 'addIdea', label: 'New' });
    scratch.claude({ type: 'addDecision', title: 'Storage', sources: ['New'] });

    expect(scratch.store.undo()).toMatchObject({ undone: false, keptIn: ['New'] });
    expect(labels()).toContain('New');
  });
});

describe('a decision', () => {
  test('that User added stays when another depends on it since', () => {
    scratch.owner({ type: 'addDecision', title: 'Storage' });
    scratch.claude({ type: 'addDecision', title: 'Format', dependsOn: ['D1'] });

    expect(scratch.store.undo().undone).toBe(false);
    expect(scratch.board.decisions.map((decision) => decision.id)).toEqual(['D1', 'D2']);
  });

  test('stays marked for a check as long as the answer that it waits for stays', () => {
    scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage' }, { title: 'Format', dependsOn: ['D1'] }] });
    scratch.owner({ type: 'answerDecision', decision: 'D1', text: 'A file' });
    scratch.claude({ type: 'decide', decision: 'D1', outcome: 'A file' });

    expect(scratch.store.undo()).toMatchObject({ undone: false, keptIn: ['D1'] });
    expect(scratch.decision('D2').awaitingRecheck).toBe('D1');
  });

  test('stays to be checked as long as the point under it stays open again', () => {
    scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage' }, { title: 'Format', dependsOn: ['D1'] }] }, { type: 'decide', decision: 'D1', outcome: 'A file' }, { type: 'decide', decision: 'D2', outcome: 'JSON' });
    scratch.owner({ type: 'reopenDecision', decision: 'D1' });
    scratch.claude({ type: 'updateDecision', decision: 'D1', waitingOn: 'The size of a board' });

    expect(scratch.store.undo().undone).toBe(false);
    expect(scratch.board.decisions.map((decision) => decision.state)).toEqual(['waiting', 'toCheck']);
  });

  test('gets no answer back with an option that Claude took away since', () => {
    scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage', options: [{ key: 'A', label: 'A file', caseFor: '', caseAgainst: '', leadsTo: '' }] }] }, { type: 'decide', decision: 'D1', option: 'A', outcome: 'A file' });
    scratch.owner({ type: 'reopenDecision', decision: 'D1' });
    scratch.claude({ type: 'updateDecision', decision: 'D1', options: [{ key: 'B', label: 'A database', caseFor: '', caseAgainst: '', leadsTo: '' }] });

    expect(scratch.store.undo().undone).toBe(false);
    expect(scratch.decision('D1')).toMatchObject({ state: 'open', answer: null });
  });
});
