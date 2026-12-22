import { type ChangedLine, withLineFeeds } from '../../../../lib/source-lines/SourceLinesInterface.ts';
import { type Board, type Decision, type Idea, type Plan, type Research, type Review, type Sketch, normalizeBoard } from '../../../../shared/board.ts';
import type { JsonValue } from '../../@types/FieldCheckTypes.ts';
import type { StoredBoard, StoredDecision, StoredIdea, StoredPlan, StoredResearch, StoredReview, StoredSketch } from '../@types/BoardFileTypes.ts';
import { NumberCountUtil } from './NumberCountUtil.ts';

const DECISION_ID_IN_TEXT = /\b(?:D\d+|A)\b/g;

function currentIdea(stored: StoredIdea): Idea {
  return {
    ...stored,
    author:            stored.author ?? 'claude',
    // Settled was a holding list in earlier boards; agreement now happens in Decide, so its ideas return to the graph.
    place:             stored.place === 'settled' ? 'board' : (stored.place ?? 'board'),
    pinned:            stored.pinned ?? false,
    clusterId:         stored.clusterId ?? null,
    proposedCutReason: stored.proposedCutReason ?? null,
    cutObjection:      stored.cutObjection ?? null,
    previousLabel:     stored.previousLabel ?? null,
    revision:          stored.revision ?? 0,
  };
}

function isText(value: JsonValue): value is string {
  return String(value) === value;
}

/** Earlier versions took any value here; one text could name several decisions. */
function idsIn(dependsOn: JsonValue): string[] {
  if (Array.isArray(dependsOn)) return dependsOn.filter(isText);

  return isText(dependsOn) ? (dependsOn.match(DECISION_ID_IN_TEXT) ?? []) : [];
}

function currentDecision(stored: StoredDecision): Decision {
  return {
    ...stored,
    kind:          stored.kind ?? 'raised',
    state:         stored.state ?? 'open',
    sourceIdeaIds: stored.sourceIdeaIds ?? [],
    whyItMatters:  stored.whyItMatters ?? '',
    buildsOn:      stored.buildsOn ?? '',
    dependsOn:     idsIn(stored.dependsOn ?? []),
    facts:         (stored.facts ?? []).map((fact) => ({ ...fact, source: fact.source ?? '', verified: fact.verified ?? false })),
    options:       (stored.options ?? []).map((option) => ({
      ...option,
      author:      option.author ?? 'claude',
      caseFor:     option.caseFor ?? '',
      caseAgainst: option.caseAgainst ?? '',
      leadsTo:     option.leadsTo ?? '',
    })),
    position:          stored.position ?? '',
    positionOptionKey: stored.positionOptionKey ?? null,
    flip:              stored.flip ?? '',
    waitingOn:         stored.waitingOn ?? null,
    answer:            stored.answer ? { ...stored.answer, optionKey: stored.answer.optionKey ?? null, text: stored.answer.text ?? null } : null,
    claudeReply:       stored.claudeReply ?? null,
    outcome:           stored.outcome ?? null,
    assumptions:       (stored.assumptions ?? []).map((assumption) => ({
      ...assumption,
      reason:    assumption.reason ?? '',
      confirmed: assumption.confirmed ?? false,
      pulledOut: assumption.pulledOut ?? false,
    })),
    revision: stored.revision ?? 0,
  };
}

/** Earlier versions cut a source with Windows line ends at the line feed, which left the rest of the line end on each line. */
function currentChangedLine(stored: ChangedLine): ChangedLine {
  const withoutLineEnd = (line: string) => line.replace(/\r$/, '');

  return { ...stored, text: withoutLineEnd(stored.text), before: stored.before.map(withoutLineEnd) };
}

function currentSketch(stored: StoredSketch): Sketch {
  return {
    ...stored,
    source:  withLineFeeds(stored.source),
    changes: (stored.changes ?? []).map((change) => ({
      ...change,
      said:    change.said ?? null,
      about:   change.about ?? null,
      result:  change.result ?? null,
      added:   (change.added ?? []).map(currentChangedLine),
      removed: (change.removed ?? []).map(currentChangedLine),
    })),
    revision:        stored.revision ?? 0,
    acceptedEditIds: stored.acceptedEditIds ?? [],
  };
}

function currentReview(stored: StoredReview): Review {
  return { ...stored, verdict: stored.verdict ?? null, notes: stored.notes ?? '' };
}

function currentPlan(stored: StoredPlan): Plan {
  return {
    ...stored,
    comments:    stored.comments?.map((comment) => ({ ...comment, blockIndex: comment.blockIndex ?? 0, excerpt: comment.excerpt ?? '', revision: comment.revision ?? 0 })),
    review:      stored.review && currentReview(stored.review),
    updatedNote: stored.updatedNote ?? null,
    revision:    stored.revision ?? 0,
  };
}

function currentResearch(stored: StoredResearch): Research {
  return {
    ...stored,
    state:       stored.state ?? 'done',
    askedBy:     stored.askedBy ?? 'claude',
    summary:     stored.summary ?? '',
    body:        stored.body ?? '',
    sources:     stored.sources ?? [],
    ideaIds:     stored.ideaIds ?? [],
    decisionIds: stored.decisionIds ?? [],
    review:      stored.review && currentReview(stored.review),
    revision:    stored.revision ?? 0,
  };
}

/** Fills what an older or partial file lacks and leaves out nothing, also not the fields it does not know. */
function currentBoard(stored: StoredBoard): Board {
  return normalizeBoard({
    ...stored,
    decisionCount:    NumberCountUtil.decisionCount(stored),
    planCommentCount: NumberCountUtil.planCommentCount(stored),
    ideas:            (stored.ideas ?? []).map(currentIdea),
    links:            (stored.links ?? []).map((link) => ({ ...link, revision: link.revision ?? 0 })),
    clusters:         (stored.clusters ?? []).map((cluster) => ({ ...cluster, folded: cluster.folded ?? false, revision: cluster.revision ?? 0 })),
    decisions:        (stored.decisions ?? []).map(currentDecision),
    sketches:         (stored.sketches ?? []).map(currentSketch),
    plan:             stored.plan ? currentPlan(stored.plan) : null,
    research:         (stored.research ?? []).map(currentResearch),
    history:          (stored.history ?? []).map((entry) => ({ ...entry, actor: entry.actor ?? 'claude', revision: entry.revision ?? 0 })),
    removals:         (stored.removals ?? []).map((removal) => ({ ...removal, revision: removal.revision ?? 0 })),
  });
}

/** Turns a board from any earlier version into one of today. */
export const BoardMigrationUtil = { currentBoard } as const;
