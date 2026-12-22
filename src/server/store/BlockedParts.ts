import { type Board, type Link, possibilitiesLimit } from '../../shared/board.ts';
import { LabelUtil } from '../transaction/utils/LabelUtil.ts';
import type { StayReason, StayingPart, UndoPart } from './@types/UndoTypes.ts';
import { isMarkedForCheck, marksForCheckAgain, restoresState } from './UndoParts.ts';
import { EntityFieldUtil } from './utils/EntityFieldUtil.ts';

/** `board` is the board as the open parts would make it. */
interface Attempt {
  board:   Board;
  open:    UndoPart[];
  staying: StayingPart[];
}

type Rule = (attempt: Attempt) => StayingPart[];

/** Moving an idea off the board clears these. */
const FIELDS_ONLY_ON_THE_BOARD = ['pinned', 'proposedCutReason'];

const RULES: Rule[] = [
  partsOfAnIdeaThatStaysAway,
  linksOfAnIdeaThatStays,
  partsOfAnAnswerThatStays,
  statesThatTakeNoCheck,
  ranksOfARowThatIsRankedSince,
  linksWithoutAnIdea,
  linksOfAPairThatIsLinked,
  ideasThatAreLinkedSince,
  clustersThatAreMissing,
  clustersThatAreInUse,
  namesThatAreTaken,
  ideasThatFindTheRowFull,
  marksOfTheBoardElsewhere,
  ideasAndDecisionsThatAreNamedSince,
  optionsThatAreMissing,
];

/** The open parts that must stay as they are to keep the board consistent, by the first rule that finds some: leaving those can settle the rest. */
export function blockedParts(attempt: Attempt): StayingPart[] {
  for (const rule of RULES) {
    const blocked = rule(attempt);

    if (blocked.length > 0) return blocked;
  }

  return [];
}

/** After a merge the idea that is kept holds the links of the other one, so taking those off would lose them. */
function partsOfAnIdeaThatStaysAway({ open, staying }: Attempt): StayingPart[] {
  if (!staying.some(({ part }) => part.kind === 'idea' && part.change === 'putBack')) return [];

  return blocked(open.filter(({ kind }) => kind === 'idea' || kind === 'link' || kind === 'cluster'), null);
}

function linksOfAnIdeaThatStays({ open, staying }: Attempt): StayingPart[] {
  const stayingIds = staying.flatMap(({ part }) => (part.kind === 'idea' && part.change === 'takeOff' ? [part.id] : []));

  return blocked(open.filter(({ change, after }) => change === 'takeOff' && after && 'from' in after && (stayingIds.includes(after.from) || stayingIds.includes(after.to))), null);
}

/** An answer clears the reply before it and marks what depends on it; a reopened point does the same. */
function partsOfAnAnswerThatStays({ open, staying }: Attempt): StayingPart[] {
  const stayingIds = staying.flatMap(({ part }) => (restoresState(part) ? [part.id] : []));

  return blocked(open.filter((part) => {
    const { id, fields, after } = part;

    if (!after || !('dependsOn' in after)) return false;

    if (fields.includes('claudeReply')) return stayingIds.includes(id);

    if (fields.includes('awaitingRecheck')) return stayingIds.includes(after.awaitingRecheck ?? '') || (marksForCheckAgain(part) && stayingIds.includes(id));

    return fields.includes('state') && after.state === 'toCheck' && stayingIds.some((stayingId) => after.dependsOn.includes(stayingId));
  }), null);
}

/** Claude checks no point that is parked or dropped, so a mark there would never go. */
function statesThatTakeNoCheck({ board, open }: Attempt): StayingPart[] {
  return blocked(open.filter((part) => {
    const decision = restoresState(part) ? board.decisions.find(({ id }) => id === part.id) : undefined;

    return decision !== undefined && ['parked', 'dropped'].includes(decision.state) && isMarkedForCheck(decision);
  }), 'changedSince');
}

/** An order is one fact about the whole row: a part of the earlier one would mix two orders. */
function ranksOfARowThatIsRankedSince({ board, open, staying }: Attempt): StayingPart[] {
  const isRankedSince = staying.some(({ part }) => part.kind === 'idea' && part.fields.includes('rank') && board.ideas.some((idea) => idea.id === part.id));

  return isRankedSince ? blocked(open.filter(({ fields }) => fields.includes('rank')), null) : [];
}

function linksWithoutAnIdea({ board, open }: Attempt): StayingPart[] {
  const isOnBoard = (id: string) => board.ideas.some((idea) => idea.id === id);

  return blocked(open.filter((part) => {
    const link = returningLink(board, part);

    return link !== undefined && !(isOnBoard(link.from) && isOnBoard(link.to));
  }), 'changedSince');
}

function linksOfAPairThatIsLinked({ board, open }: Attempt): StayingPart[] {
  return blocked(open.filter((part) => {
    const link = returningLink(board, part);

    return link !== undefined && board.links.some((other) => other !== link && joinsSamePair(other, link));
  }), 'changedSince');
}

function ideasThatAreLinkedSince({ board, open }: Attempt): StayingPart[] {
  return blocked(open.filter(({ kind, id, change }) => kind === 'idea' && change === 'takeOff' && board.links.some((link) => link.from === id || link.to === id)), 'changedSince');
}

function clustersThatAreMissing({ board, open }: Attempt): StayingPart[] {
  return blocked(open.filter(({ kind, id, fields }) => {
    const clusterId = kind === 'idea' && fields.includes('clusterId') ? board.ideas.find((idea) => idea.id === id)?.clusterId : null;

    return Boolean(clusterId) && !board.clusters.some((cluster) => cluster.id === clusterId);
  }), 'changedSince');
}

function clustersThatAreInUse({ board, open }: Attempt): StayingPart[] {
  return blocked(open.filter(({ kind, id, change }) => kind === 'cluster' && change === 'takeOff' && board.ideas.some((idea) => idea.clusterId === id)), 'changedSince');
}

function namesThatAreTaken({ board, open }: Attempt): StayingPart[] {
  return blocked(open.filter(({ kind, id, change, fields }) => {
    if (change !== 'putBack' && !fields.includes('label')) return false;
    const labelled = kind === 'idea' ? board.ideas : kind === 'cluster' ? board.clusters : [];
    const own = labelled.find((item) => item.id === id);

    return own !== undefined && labelled.some((other) => other !== own && LabelUtil.isSameLabel(other.label, own.label));
  }), 'nameIsTaken');
}

function ideasThatFindTheRowFull({ board, open }: Attempt): StayingPart[] {
  const row = board.ideas.filter((idea) => idea.place === 'arrived');
  const tooMany = row.length - possibilitiesLimit;

  if (tooMany <= 0) return [];
  const returning = open.filter(({ kind, id, change, fields }) => kind === 'idea' && (change === 'putBack' || fields.includes('place')) && row.some((idea) => idea.id === id));

  return blocked(returning.slice(-tooMany), 'rowIsFull');
}

function marksOfTheBoardElsewhere({ board, open }: Attempt): StayingPart[] {
  return blocked(open.filter(({ kind, id, fields, before }) => {
    if (kind !== 'idea' || !fields.some((field) => field === 'place' || FIELDS_ONLY_ON_THE_BOARD.includes(field))) return false;
    const idea = board.ideas.find((candidate) => candidate.id === id);

    if (!idea || !before || idea.place === 'board' || !(idea.pinned || idea.proposedCutReason)) return false;

    return !['place', ...FIELDS_ONLY_ON_THE_BOARD].every((field) => EntityFieldUtil.isSameValue(idea, before, field));
  }), 'changedSince');
}

/** A point or research can name what is not there; only one from after the action counts on it. */
function ideasAndDecisionsThatAreNamedSince({ board, open }: Attempt): StayingPart[] {
  return blocked(open.filter(({ kind, id, change, after }) => {
    if (change !== 'takeOff' || !after) return false;
    const decisions = board.decisions.filter(({ revision }) => revision > after.revision);
    const research = board.research.filter(({ revision }) => revision > after.revision);

    if (kind === 'idea') return decisions.some(({ sourceIdeaIds }) => sourceIdeaIds.includes(id)) || research.some(({ ideaIds }) => ideaIds.includes(id));

    return kind === 'decision' && (decisions.some(({ dependsOn }) => dependsOn.includes(id)) || research.some(({ decisionIds }) => decisionIds.includes(id)));
  }), 'changedSince');
}

function optionsThatAreMissing({ board, open }: Attempt): StayingPart[] {
  return blocked(open.filter(({ kind, id, fields }) => {
    if (kind !== 'decision' || !['answer', 'positionOptionKey', 'options'].some((field) => fields.includes(field))) return false;
    const decision = board.decisions.find((candidate) => candidate.id === id);
    const namedKeys = [decision?.answer?.optionKey, decision?.positionOptionKey].filter(Boolean);

    return namedKeys.some((key) => !decision?.options.some((option) => option.key === key));
  }), 'changedSince');
}

function blocked(parts: UndoPart[], reason: StayReason | null): StayingPart[] {
  return parts.map((part) => ({ part, reason }));
}

function returningLink(board: Board, { kind, id, change }: UndoPart): Link | undefined {
  return kind === 'link' && change === 'putBack' ? board.links.find((link) => link.id === id) : undefined;
}

export function joinsSamePair(first: Link, second: Link): boolean {
  return (first.from === second.from && first.to === second.to) || (first.from === second.to && first.to === second.from);
}