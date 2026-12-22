import { type Mock, afterEach, beforeEach, expect, spyOn, test } from 'bun:test';
import { createSeededRandom } from '../../lib/source-lines/testing/SeededRandom.ts';
import { type Action, type Author, type Board, possibilitiesLimit } from '../../shared/board.ts';
import * as WriteBoardFile from '../adapters/board-file/WriteBoardFile.ts';
import { ScratchBoard } from '../testing/ScratchBoard.ts';
import type { EntityKey } from '../transaction/@types/EntityTypes.ts';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import { EntityUtil } from '../transaction/utils/EntityUtil.ts';

/**
 * Random actions of both sides mixed with undo, on few names so that they meet often. After each step the board must hold
 * together, and no undo may take away what Claude added or bring back what Claude took away. A failing round names its seed.
 */

const ROUNDS = 60;
const STEPS_PER_ROUND = 90;
const LABELS = ['Cost', 'cost!', 'Report', 'Scope', 'Outcomes', 'Baseline', 'Reuse', 'Audience', 'Format', 'Storage', 'Editor', 'Reader', 'Topic', 'Survey', 'Review', 'Archive'];
const CLUSTER_LABELS = ['Group', 'group!', 'Other group'];

let scratch:          ScratchBoard;
let writingBoardFile: Mock<typeof WriteBoardFile.writeBoardFile>;

/** Nothing here reads the file back, and thousands of writes that wait for the disk go over the time limit on a busy machine. */
beforeEach(() => {
  writingBoardFile = spyOn(WriteBoardFile, 'writeBoardFile').mockImplementation(() => {});
  scratch = new ScratchBoard();
});

afterEach(() => {
  scratch.remove();
  writingBoardFile.mockRestore();
});

/** Most of the names are there from the start, some of them linked and grouped, since an action on what is not there is refused. */
function startRound(): void {
  scratch.remove();
  scratch = new ScratchBoard();
  scratch.claude(...LABELS.slice(0, 9).map((label): Action => ({ type: 'addIdea', label, place: 'possible' })));
  scratch.claude(...LABELS.slice(1, 5).map((label, index): Action => ({ type: 'link', from: label, to: pickFrom(() => index, LABELS) })));
  scratch.claude({ type: 'cluster', label: 'Group', ideas: LABELS.slice(0, 3) });
  scratch.claude({ type: 'addDecision', title: 'Storage' }, { type: 'addDecision', title: 'Format', dependsOn: ['D1'] });
  scratch.claude({ type: 'addDecision', title: 'Assumed', kind: 'assumptions', assumptions: [{ text: 'One file' }, { text: 'One reader' }] });
}

type Random = (limit: number) => number;

function pickFrom<Item>(random: Random, items: readonly Item[]): Item {
  const item = items[random(items.length)];

  if (item === undefined) throw new Error('There is nothing to pick from');

  return item;
}

/** Many names fill the possibilities row; few names meet often in links and clusters. */
const labelsOfRound = (seed: number) => (seed % 2 === 0 ? LABELS.slice(0, 3) : LABELS);

/** With the text that is there now, since any other is refused. */
const assumptionAt = (index: number) => ({ index, text: scratch.decision('A').assumptions[index]?.text ?? '' });

function randomAction(random: Random, labels: string[], otherLabels = labels): Action {
  const [idea, other, cluster] = [pickFrom(random, labels), pickFrom(random, otherLabels), pickFrom(random, CLUSTER_LABELS)];
  const decision = `D${1 + random(6)}`;

  const actionsOnIdeas: (() => Action)[] = [
    () => ({ type: 'addIdea', label: idea, place: 'possible' }),
    () => ({ type: 'addIdea', label: idea, place: 'possible' }),
    () => ({ type: 'addIdea', label: idea, buildsOn: [other], cluster }),
    () => ({ type: 'addIdea', label: idea }),
    () => ({ type: 'removeIdea', idea }),
    () => ({ type: 'merge', keep: idea, absorb: other }),
    () => ({ type: 'rename', idea, label: other }),
    () => ({ type: 'pin', idea, pinned: random(2) === 0 }),
    () => ({ type: 'describeIdea', idea, reason: `Reason ${random(1000)}` }),
    () => ({ type: 'move', idea, to: pickFrom(random, ['board', 'arrived', 'arrived', 'outOfScope', 'parked'] as const) }),
    () => ({ type: 'proposeCut', idea, reason: 'Too much' }),
    () => ({ type: 'answerProposedCut', idea, accept: random(2) === 0 }),
    () => ({ type: 'rankPossibilities', ideas: [idea, other] }),
    () => ({ type: 'link', from: idea, to: other, kind: pickFrom(random, ['buildsOn', 'pullsAgainst', 'alternativeTo'] as const) }),
    () => ({ type: 'unlink', from: idea, to: other }),
    () => ({ type: 'cluster', label: cluster, ideas: [idea, other] }),
    () => ({ type: 'foldCluster', cluster, folded: random(2) === 0 }),
    () => ({ type: 'removeCluster', cluster }),
  ];

  const actionsOnDecisions: (() => Action)[] = [
    () => ({ type: 'addDecision', title: idea, dependsOn: random(2) === 0 ? [decision] : [] }),
    () => ({ type: 'startDeciding' }),
    () => ({ type: 'answerDecision', decision, text: 'Yes' }),
    () => ({ type: 'focusDecision', decision }),
    () => ({ type: 'decide', decision, outcome: 'Done' }),
    () => ({ type: 'reopenDecision', decision }),
    () => ({ type: 'removeDecision', decision }),
    () => ({ type: 'confirmCurrent', decisions: [decision] }),
    () => ({ type: 'dropDecision', decision: pickFrom(random, [decision, 'A']) }),
    () => ({ type: 'parkDecision', decision: pickFrom(random, [decision, 'A']) }),
    () => ({ type: 'reopenDecision', decision: 'A' }),
    () => ({ type: 'confirmAssumptions', assumptions: pickFrom(random, [[0], [1], [0, 1]]).map(assumptionAt) }),
    () => ({ type: 'pullOutAssumption', ...assumptionAt(random(2)) }),
    () => ({ type: 'updateDecision', decision: 'A', assumptions: [{ text: `Assumed ${random(1000)}` }, { text: 'One reader' }] }),
  ];

  return pickFrom(random, otherLabels === LABELS ? [...actionsOnIdeas, ...actionsOnDecisions] : actionsOnIdeas)();
}

/** Tells if the board took the actions; most refusals are a name that is not there. */
function wasTaken(actor: Author, actions: Action[]): boolean {
  try {
    scratch.store.apply(actions, actor);

    return true;
  } catch (error) {
    if (error instanceof BoardActionError) return false;

    throw error;
  }
}

function problemsOn(board: Board): string[] {
  const ideaIds = new Set(board.ideas.map((idea) => idea.id));
  const clusterIds = new Set(board.clusters.map((cluster) => cluster.id));
  const pairs = board.links.map(({ from, to }) => [from, to].sort().join(' & '));
  const labels = board.ideas.map((idea) => idea.label.trim().toLowerCase());
  const twiceIn = (names: string[]) => names.filter((name, index) => names.indexOf(name) !== index);
  const removedIds = new Set(board.removals.map(({ kind, id }) => `${kind} ${id}`));

  return [
    ...board.links.flatMap(({ id, from, to }) => (ideaIds.has(from) && ideaIds.has(to) ? [] : [`link ${id} names a missing idea`])),
    ...board.ideas.flatMap(({ id, clusterId }) => (clusterId === null || clusterIds.has(clusterId) ? [] : [`idea ${id} names a missing cluster`])),
    ...twiceIn(pairs).map((pair) => `two links join ${pair}`),
    ...twiceIn(labels).map((label) => `two ideas are called ${label}`),
    ...twiceIn(board.ideas.map(({ id }) => id)).map((id) => `two ideas have the id ${id}`),
    ...(board.ideas.filter((idea) => idea.place === 'arrived').length > possibilitiesLimit ? ['the possibilities row is too long'] : []),
    ...(board.focusDecisionId === null || board.decisions.some(({ id }) => id === board.focusDecisionId) ? [] : ['the point in focus is missing']),
    ...board.decisions.flatMap(({ id, state, assumptions }) => (state === 'decided' && assumptions.some(({ confirmed, pulledOut }) => !confirmed && !pulledOut) ? [`${id} is decided with an open assumption`] : [])),
    ...board.decisions.flatMap(({ id, state, awaitingRecheck }) => (['parked', 'dropped'].includes(state) && awaitingRecheck ? [`${id} is ${state} and marked for a check`] : [])),
    ...board.ideas.flatMap(({ id }) => (removedIds.has(`idea ${id}`) ? [`idea ${id} is listed as removed`] : [])),
  ];
}

function labelsTouchedLast(board: Board, labelsWithout: string[]): string[] {
  const labels = board.ideas.flatMap(({ label, revision }) => (revision === board.revision ? [label] : []));

  return labels.length > 0 ? labels : labelsWithout;
}

const idsOn = (board: Board) => new Set((['idea', 'link', 'cluster', 'decision'] as const).flatMap((kind) => EntityUtil.listOf(board, kind).map(({ id }) => EntityUtil.keyOf(kind, id))));

test('the board holds together after each step, and the work of Claude stays', () => {
  let undoCount = 0;
  let partialUndoCount = 0;

  for (let seed = 1; seed <= ROUNDS; seed++) {
    const random = createSeededRandom(seed);
    const addedByClaude = new Set<EntityKey>();
    const takenAwayByClaude = new Set<EntityKey>();
    const reasonsByClaude = new Map<string, string | undefined>();
    const labels = labelsOfRound(seed);
    /** What User last worked on: Claude goes on with it half of the time, since an undo meets nothing new otherwise. */
    let labelsInUse = labels;
    startRound();

    for (let step = 1; step <= STEPS_PER_ROUND; step++) {
      const before = scratch.board;
      const isUndo = random(4) === 0 && scratch.store.canUndo();
      const actor = random(5) < 2 ? 'owner' : 'claude';

      if (isUndo) {
        const { keptIn } = scratch.store.undo();
        undoCount += 1;
        partialUndoCount += keptIn.length > 0 ? 1 : 0;
      } else if (!wasTaken(actor, Array.from({ length: random(5) === 0 ? 2 : 1 }, () => randomAction(random, actor === 'claude' && random(2) === 0 ? labelsInUse : labels, labels)))) {
        continue;
      }

      const after = scratch.board;
      const [idsBefore, idsAfter] = [idsOn(before), idsOn(after)];
      const problems = problemsOn(after);

      if (isUndo) {
        for (const id of addedByClaude) if (idsBefore.has(id) && !idsAfter.has(id)) problems.push(`the undo took off ${id} of Claude`);

        for (const id of idsAfter) if (!idsBefore.has(id) && takenAwayByClaude.has(id)) problems.push(`the undo brought back ${id}, which Claude took away`);

        for (const { id, reason } of after.ideas) if (reasonsByClaude.has(id) && reasonsByClaude.get(id) !== reason) problems.push(`the undo changed what Claude wrote on ${id}`);
      }

      expect({ seed, step, problems }).toEqual({ seed, step, problems: [] });

      for (const id of idsAfter) {
        if (idsBefore.has(id)) continue;
        takenAwayByClaude.delete(id);

        if (!isUndo && actor === 'claude') addedByClaude.add(id);
      }

      for (const id of idsBefore) {
        if (idsAfter.has(id)) continue;
        addedByClaude.delete(id);
        reasonsByClaude.delete(EntityUtil.kindAndIdOf(id)[1]);

        if (!isUndo && actor === 'claude') takenAwayByClaude.add(id);
      }

      if (isUndo) continue;

      if (actor === 'owner') labelsInUse = labelsTouchedLast(after, labels);

      for (const { id, reason } of after.ideas) {
        if (before.ideas.find((idea) => idea.id === id)?.reason === reason) continue;

        if (actor === 'claude') reasonsByClaude.set(id, reason);
        else reasonsByClaude.delete(id);
      }
    }
  }

  expect(undoCount).toBeGreaterThan(ROUNDS);
  expect(partialUndoCount).toBeGreaterThan(5);
});

/** An undo puts what it brings back at the end of its list, and is a new revision; nothing else may differ. */
function contentOf({ ideas, links, clusters, decisions, focusDecisionId, decisionsStarted }: Board) {
  const withoutRevision = <Item extends { id: string; revision: number }>(items: Item[]) => items.map((item) => ({ ...item, revision: 0 })).sort((a, b) => a.id.localeCompare(b.id));

  return { ideas: withoutRevision(ideas), links: withoutRevision(links), clusters: withoutRevision(clusters), decisions: withoutRevision(decisions.map((decision) => ({ ...decision, awaitingRecheck: decision.awaitingRecheck ?? null }))), focusDecisionId, decisionsStarted };
}

test('an undo directly after an action restores the board as it was', () => {
  let undoCount = 0;

  for (let seed = 1; seed <= ROUNDS; seed++) {
    const random = createSeededRandom(seed);
    startRound();

    for (let step = 1; step <= STEPS_PER_ROUND; step++) {
      const actions = Array.from({ length: 1 + random(3) }, () => randomAction(random, labelsOfRound(seed)));

      if (random(2) !== 0) {
        wasTaken('claude', actions);
        continue;
      }

      const before = contentOf(scratch.board);
      const entries = scratch.board.history.length;

      if (!wasTaken('owner', actions) || scratch.board.history.length === entries) continue;

      try {
        const { keptIn } = scratch.store.undo(scratch.board.revision);
        expect({ seed, step, actions, keptIn, content: contentOf(scratch.board) }).toEqual({ seed, step, actions, keptIn: [], content: before });
        undoCount += 1;
      } catch (error) {
        // An action that touches nothing, such as a new focus alone, is no undo step.
        if (!(error instanceof BoardActionError)) throw error;
      }

      wasTaken('owner', actions);
    }
  }

  expect(undoCount).toBeGreaterThan(ROUNDS);
});
