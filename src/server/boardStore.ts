import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import {
  type Action,
  type ActionResult,
  type Author,
  type Board,
  type ChangesSince,
  type Cluster,
  type Idea,
  type IdeaPlace,
  type Link,
  type LinkKind,
  type Reference,
  type Decision,
  type Sketch,
  type UndoResult,
  emptyBoard,
  normalizeBoard,
  placeTitles,
  possibilitiesLimit,
} from '../shared/board.ts';
import { applyDecisionAction } from './decisionActions.ts';
import type { CodeNames, SketchAction } from './model/@types/SketchActionTypes.ts';
import { applySketchAction, isSketchAction, requestIsAcceptedAlready } from './model/SketchActions.ts';
import { SketchRefusedError } from './model/SketchRefusedError.ts';
import { SketchSourceHistory } from './model/SketchSourceHistory.ts';
import { type SketchUndoStep, extendUndoStep, sketchUndoStepFor, undoSketchStep } from './model/SketchUndo.ts';
import { SketchWordingUtil } from './model/utils/SketchWordingUtil.ts';

const historyLimit = 300;
const removalLimit = 500;
const undoLimit = 100;
const ideaPlaces: IdeaPlace[] = ['board', 'arrived', 'outOfScope', 'parked'];

export class BoardActionError extends Error {}

type EntityKind = 'idea' | 'link' | 'cluster' | 'decision' | 'sketch';

type Entity = Idea | Link | Cluster | Decision | Sketch;

type EntityKey = `${EntityKind}:${string}`;

interface UndoEntry {
  summary:      string;
  beforeImages: Map<EntityKey, Entity | null>;
  /** Claude changes a sketch while User works in it, so a sketch is not restored whole from its before image. */
  sketches:     SketchUndoStep;
}

/** The last history entry, while it is typing in one sketch that a next edit can join. */
interface Typing {
  actor:    Author;
  sketchId: string;
  revision: number;
}

/** Applies a list of actions to a working copy, recording what each touched, so the whole list lands or none of it. */
export class Transaction {
  readonly board:     Board;
  readonly beforeImages = new Map<EntityKey, Entity | null>();
  readonly summaries: string[] = [];
  /** Summaries of requests to Claude, kept apart so a watcher can wake Claude for these alone. */
  readonly requests:  string[] = [];

  constructor(private readonly original: Board, readonly actor: Author, private readonly sketchSources: SketchSourceHistory) {
    this.board = structuredClone(original);
  }

  /** The revision this transaction will commit as. */
  get nextRevision(): number {
    return this.original.revision + 1;
  }

  touch(kind: EntityKind, id: string): void {
    const key: EntityKey = `${kind}:${id}`;

    if (this.beforeImages.has(key)) return;
    const existing = entityList(this.original, kind).find((entity) => entity.id === id);
    this.beforeImages.set(key, existing ? structuredClone(existing) : null);
  }

  idea(reference: Reference): Idea {
    const idea = findByReference(this.board.ideas, reference, (candidate) => candidate.label);

    if (!idea) throw new BoardActionError(`No idea matches "${reference}"`);

    return idea;
  }

  cluster(reference: Reference): Cluster {
    const cluster = findByReference(this.board.clusters, reference, (candidate) => candidate.label);

    if (!cluster) throw new BoardActionError(`No cluster matches "${reference}"`);

    return cluster;
  }

  decision(reference: string): Decision {
    const decision = this.board.decisions.find((candidate) => candidate.id.toLowerCase() === String(reference).trim().toLowerCase());

    if (!decision) throw new BoardActionError(`No decision ${reference}`);
    this.touch('decision', decision.id);

    return decision;
  }

  sourceAt(sketchId: string, revision: number): string | null {
    return this.sketchSources.sourceAt(sketchId, revision);
  }

  codeNamesAt(revision: number): CodeNames {
    return this.sketchSources.codeNamesAt(revision);
  }

  sharedCodeNamesAt(sketchId: string, revision: number): ReadonlySet<string> {
    return this.sketchSources.sharedCodeNamesAt(sketchId, revision);
  }

  touchIdea(idea: Idea): Idea {
    this.touch('idea', idea.id);

    return idea;
  }

  linkBetween(firstId: string, secondId: string): Link | undefined {
    return this.board.links.find(
      (link) => (link.from === firstId && link.to === secondId) || (link.from === secondId && link.to === firstId),
    );
  }

  addLink(from: Idea, to: Idea, kind: LinkKind): void {
    if (from.id === to.id) throw new BoardActionError(`"${from.label}" cannot link to itself`);
    const existing = this.linkBetween(from.id, to.id);

    if (existing) {
      this.touch('link', existing.id);
      this.removeLinkById(existing.id);
    }

    const link: Link = { id: linkIdentifier(from.id, kind, to.id), kind, from: from.id, to: to.id, revision: 0 };
    this.touch('link', link.id);
    this.board.links.push(link);
  }

  removeLinkById(linkId: string): void {
    this.touch('link', linkId);
    this.board.links = this.board.links.filter((link) => link.id !== linkId);
  }
}

export class BoardStore {
  private board:              Board;
  private readonly undoStack: UndoEntry[] = [];
  private readonly listeners = new Set<(board: Board) => void>();
  private typing:             Typing | null = null;
  private readonly sketchSources = new SketchSourceHistory();

  constructor(private readonly filePath: string, initialTopic: string) {
    if (existsSync(filePath)) {
      const stored: Board = JSON.parse(readFileSync(filePath, 'utf8'));

      this.board = normalizeBoard(stored);
    } else {
      this.board = emptyBoard(initialTopic);
    }

    this.sketchSources.remember(this.board.sketches, this.board.revision);

    if (!existsSync(filePath)) this.save();
  }

  current(): Board {
    return this.board;
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  subscribe(listener: (board: Board) => void): () => void {
    this.listeners.add(listener);

    return () => this.listeners.delete(listener);
  }

  changesSince(since: number): ChangesSince {
    const board = this.board;

    return {
      revision:  board.revision,
      since,
      history:   board.history.filter((entry) => entry.revision > since),
      ideas:     board.ideas.filter((idea) => idea.revision > since),
      links:     board.links.filter((link) => link.revision > since),
      clusters:  board.clusters.filter((cluster) => cluster.revision > since),
      decisions: board.decisions.filter((decision) => decision.revision > since),
      sketches:  board.sketches.filter((sketch) => sketch.revision > since),
      research:  board.research.filter((item) => item.revision > since),
      phase:     board.phase,
      plan:      board.plan && board.plan.revision > since ? board.plan : null,
      ending:    board.ending,
      removals:  board.removals.filter((removal) => removal.revision > since),
    };
  }

  apply(actions: Action[], actor: Author): ActionResult {
    if (actions.length === 0) throw new BoardActionError('No actions given');

    if (requestIsAcceptedAlready(this.board.sketches, actions)) return { revision: this.board.revision, summaries: [] };
    const transaction = new Transaction(this.board, actor, this.sketchSources);

    for (const action of actions) applyAction(transaction, action);
    const sketchesBefore = this.board.sketches;
    const touchedSketchIds = touchedIds(transaction, 'sketch');
    const typedSketchId = actions.every((action) => action.type === 'editSketch') && touchedSketchIds.length === 1 ? touchedSketchIds[0] : undefined;
    const typingContinues = typedSketchId !== undefined && this.isTyping(typedSketchId, actor);

    if (typingContinues) transaction.board.history.pop();
    this.commit(transaction, transaction.summaries);

    if (typedSketchId !== undefined) this.typing = { actor, sketchId: typedSketchId, revision: this.board.revision };
    const everySummary = [...transaction.summaries, ...transaction.requests];
    // Starting the step is not an edit: undoing it would leave the Model tab without a sketch.
    const isUndoable = actor === 'owner' && transaction.beforeImages.size > 0 && !actions.some((action) => action.type === 'startModelling');

    if (typingContinues) {
      this.extendTypingUndo(typedSketchId, actor);
    } else if (isUndoable) {
      this.undoStack.push({
        summary:      everySummary.join('; '),
        beforeImages: transaction.beforeImages,
        sketches:     sketchUndoStepFor(sketchesBefore, this.board.sketches, touchedSketchIds),
      });

      if (this.undoStack.length > undoLimit) this.undoStack.shift();
    }

    return { revision: this.board.revision, summaries: everySummary };
  }

  /** Restores what the owner's last action touched to how it was before that action; in a sketch, later changes stay. */
  undo(): UndoResult {
    const entry = this.undoStack.pop();

    if (!entry) throw new BoardActionError('Nothing to undo');
    const transaction = new Transaction(this.board, 'owner', this.sketchSources);

    for (const [key, beforeImage] of entry.beforeImages) {
      const [kind, id] = splitEntityKey(key);

      if (kind === 'sketch') continue;
      transaction.touch(kind, id);
      const list = entityList(transaction.board, kind);
      const index = list.findIndex((entity) => entity.id === id);

      if (beforeImage === null) {
        if (index >= 0) list.splice(index, 1);
      } else if (index >= 0) {
        list[index] = structuredClone(beforeImage);
      } else {
        list.push(structuredClone(beforeImage));
      }
    }

    const keptIn = undoSketchStep(transaction, entry.sketches);
    const changedSince = keptIn.map((name) => `"${name}"`).join(', ');
    const laterChangesNote = changedSince ? `; kept what changed since in ${changedSince}` : '';

    const undone = transaction.beforeImages.size > 0 || !changedSince;

    const summaries = [
      undone ? `undid: ${entry.summary}${laterChangesNote}` : `could not undo, because ${changedSince} changed since: ${entry.summary}`,
    ];

    this.commit(transaction, summaries);

    return { revision: this.board.revision, summaries, undone, keptIn };
  }

  private isTyping(sketchId: string, actor: Author): boolean {
    const typing = this.typing;

    return typing?.sketchId === sketchId && typing.actor === actor && this.board.history.at(-1)?.revision === typing.revision;
  }

  private extendTypingUndo(sketchId: string, actor: Author): void {
    const sketch = this.board.sketches.find((candidate) => candidate.id === sketchId);
    const entry = this.undoStack.at(-1);

    if (actor === 'owner' && sketch && entry) extendUndoStep(entry.sketches, sketch);
  }

  private commit(transaction: Transaction, summaries: string[]): void {
    const board = transaction.board;
    board.revision = this.board.revision + 1;

    for (const key of transaction.beforeImages.keys()) {
      const [kind, id] = splitEntityKey(key);
      const entity = entityList(board, kind).find((candidate) => candidate.id === id);

      if (entity) entity.revision = board.revision;
      else board.removals.push({ kind, id, revision: board.revision });
    }

    for (const summary of summaries) board.history.push({ revision: board.revision, actor: transaction.actor, summary, kind: 'change' });

    for (const summary of transaction.requests) board.history.push({ revision: board.revision, actor: transaction.actor, summary, kind: 'request' });
    board.history = board.history.slice(-historyLimit);
    board.removals = board.removals.slice(-removalLimit);

    this.sketchSources.remember(board.sketches, board.revision);
    this.board = board;
    this.save();

    for (const listener of this.listeners) listener(board);
  }

  private save(): void {
    const temporaryPath = `${this.filePath}.tmp`;
    writeFileSync(temporaryPath, `${JSON.stringify(this.board, null, 2)}\n`);
    renameSync(temporaryPath, this.filePath);
  }
}

function applyAction(transaction: Transaction, action: Action): void {
  const board = transaction.board;
  const summaries = transaction.summaries;

  if (isSketchAction(action)) {
    applyAndRecordSketchAction(transaction, action);

    return;
  }

  switch (action.type) {
    case 'setTopic': {
      board.topic = requireText(action.topic, 'topic');
      summaries.push(`set the topic to "${board.topic}"`);

      return;
    }

    case 'addIdea': {
      const label = requireText(action.label, 'label');
      const duplicate = board.ideas.find((idea) => sameText(idea.label, label));

      if (duplicate) {
        throw new BoardActionError(`"${label}" already exists (id ${duplicate.id}, ${placeTitles[duplicate.place].toLowerCase()})`);
      }

      const author = action.author ?? transaction.actor;
      const place = action.place ?? 'board';

      const targetPlace = place === 'possible' ? 'arrived' : place;

      if (targetPlace !== 'board' && targetPlace !== 'arrived') throw new BoardActionError('A new idea goes to "board" or "possible"');

      if (targetPlace === 'arrived') requireRoomInPossibilities(board);

      const idea: Idea = {
        id:                uniqueIdentifier(slugify(label), board.ideas.map((existing) => existing.id)),
        label,
        author,
        place:             targetPlace,
        pinned:            false,
        clusterId:         null,
        proposedCutReason: null,
        cutObjection:      null,
        previousLabel:     null,
        rank:              targetPlace === 'arrived' ? nextRank(board) : undefined,
        source:            action.source?.trim() || undefined,
        reason:            action.reason?.trim() || undefined,
        revision:          0,
      };

      transaction.touch('idea', idea.id);
      board.ideas.push(idea);
      const relations: string[] = [];

      for (const reference of action.buildsOn ?? []) {
        const target = transaction.idea(reference);
        transaction.addLink(idea, target, 'buildsOn');
        relations.push(`builds on "${target.label}"`);
      }

      for (const reference of action.pullsAgainst ?? []) {
        const target = transaction.idea(reference);
        transaction.addLink(idea, target, 'pullsAgainst');
        relations.push(`pulls against "${target.label}"`);
      }

      if (action.cluster) idea.clusterId = ensureCluster(transaction, action.cluster).id;
      const where = targetPlace === 'arrived' ? ' to the possibilities' : '';
      summaries.push(`added "${label}" (${author})${where}${relations.length ? `, ${relations.join(', ')}` : ''}`);

      return;
    }

    case 'link': {
      const from = transaction.idea(action.from);
      const to = transaction.idea(action.to);
      const kind = action.kind ?? 'buildsOn';

      if (!['buildsOn', 'pullsAgainst', 'alternativeTo'].includes(kind)) throw new BoardActionError(`Unknown link kind "${kind}"`);
      transaction.addLink(from, to, kind);
      summaries.push(`linked "${from.label}" ${linkWords[kind]} "${to.label}"`);

      return;
    }

    case 'unlink': {
      const from = transaction.idea(action.from);
      const to = transaction.idea(action.to);
      const link = transaction.linkBetween(from.id, to.id);

      if (!link) throw new BoardActionError(`"${from.label}" and "${to.label}" are not linked`);
      transaction.removeLinkById(link.id);
      summaries.push(`unlinked "${from.label}" and "${to.label}"`);

      return;
    }

    case 'rankPossibilities': {
      const ordered = (action.ideas ?? []).map((reference) => transaction.touchIdea(transaction.idea(reference)));

      ordered.forEach((idea, index) => {
        idea.rank = index + 1;
      });
      summaries.push(`ranked the possibilities: ${ordered.map((idea) => `"${idea.label}"`).join(', ')}`);

      return;
    }

    case 'describeIdea': {
      const idea = transaction.touchIdea(transaction.idea(action.idea));

      if (action.source !== undefined) idea.source = action.source.trim() || undefined;

      if (action.reason !== undefined) idea.reason = action.reason.trim() || undefined;
      summaries.push(`described "${idea.label}"`);

      return;
    }

    case 'move': {
      if (!ideaPlaces.includes(action.to)) throw new BoardActionError(`Unknown place "${action.to}"`);
      const idea = transaction.touchIdea(transaction.idea(action.idea));
      const from = idea.place;

      if (action.to === 'arrived' && from !== 'arrived') {
        requireRoomInPossibilities(board);
        idea.rank = nextRank(board);
      }

      idea.place = action.to;

      if (action.to !== 'board') {
        idea.proposedCutReason = null;
        idea.pinned = false;
      }

      summaries.push(describeMove(idea.label, from, action.to));

      return;
    }

    case 'pin': {
      const idea = transaction.touchIdea(transaction.idea(action.idea));
      idea.pinned = Boolean(action.pinned);
      summaries.push(`${idea.pinned ? 'pinned' : 'unpinned'} "${idea.label}" as central`);

      return;
    }

    case 'rename': {
      const idea = transaction.touchIdea(transaction.idea(action.idea));
      const label = requireText(action.label, 'label');
      const clash = board.ideas.find((other) => other.id !== idea.id && sameText(other.label, label));

      if (clash) throw new BoardActionError(`"${label}" already exists (id ${clash.id}); merge instead`);
      summaries.push(`renamed "${idea.label}" to "${label}"`);
      idea.previousLabel = idea.label;
      idea.label = label;

      return;
    }

    case 'merge': {
      const keep = transaction.touchIdea(transaction.idea(action.keep));
      const absorb = transaction.touchIdea(transaction.idea(action.absorb));

      if (keep.id === absorb.id) throw new BoardActionError('An idea cannot merge into itself');

      for (const link of board.links.filter((candidate) => candidate.from === absorb.id || candidate.to === absorb.id)) {
        transaction.removeLinkById(link.id);
        const otherId = link.from === absorb.id ? link.to : link.from;

        if (otherId === keep.id || transaction.linkBetween(keep.id, otherId)) continue;
        const other = transaction.idea(otherId);

        if (link.from === absorb.id) transaction.addLink(keep, other, link.kind);
        else transaction.addLink(other, keep, link.kind);
      }

      keep.pinned = keep.pinned || absorb.pinned;
      keep.clusterId = keep.clusterId ?? absorb.clusterId;
      board.ideas = board.ideas.filter((idea) => idea.id !== absorb.id);
      summaries.push(`merged "${absorb.label}" into "${keep.label}"`);

      return;
    }

    case 'proposeCut': {
      const idea = transaction.touchIdea(transaction.idea(action.idea));
      idea.proposedCutReason = requireText(action.reason, 'reason');
      summaries.push(`proposed cutting "${idea.label}": ${idea.proposedCutReason}`);

      return;
    }

    case 'answerProposedCut': {
      const idea = transaction.touchIdea(transaction.idea(action.idea));

      if (!idea.proposedCutReason) throw new BoardActionError(`No cut is proposed for "${idea.label}"`);
      idea.proposedCutReason = null;

      if (action.accept) {
        idea.place = 'outOfScope';
        idea.pinned = false;
        summaries.push(`accepted the proposed cut: "${idea.label}" is out of scope`);
      } else {
        summaries.push(`refused the proposed cut: "${idea.label}" stays`);
      }

      return;
    }

    case 'setCutObjection': {
      const idea = transaction.touchIdea(transaction.idea(action.idea));
      idea.cutObjection = action.reason ? action.reason.trim() : null;
      summaries.push(idea.cutObjection ? `objects to cutting "${idea.label}": ${idea.cutObjection}` : `dropped the objection on "${idea.label}"`);

      return;
    }

    case 'cluster': {
      const cluster = ensureCluster(transaction, requireText(action.label, 'label'));
      const members = (action.ideas ?? []).map((reference) => transaction.touchIdea(transaction.idea(reference)));

      for (const member of members) member.clusterId = cluster.id;
      summaries.push(`grouped ${members.map((member) => `"${member.label}"`).join(', ') || 'nothing'} as "${cluster.label}"`);

      return;
    }

    case 'foldCluster': {
      const cluster = transaction.cluster(action.cluster);
      transaction.touch('cluster', cluster.id);
      cluster.folded = Boolean(action.folded);
      summaries.push(`${cluster.folded ? 'folded' : 'opened'} the cluster "${cluster.label}"`);

      return;
    }

    case 'removeCluster': {
      const cluster = transaction.cluster(action.cluster);
      transaction.touch('cluster', cluster.id);

      for (const idea of board.ideas.filter((candidate) => candidate.clusterId === cluster.id)) {
        transaction.touchIdea(idea).clusterId = null;
      }

      board.clusters = board.clusters.filter((candidate) => candidate.id !== cluster.id);
      summaries.push(`ungrouped the cluster "${cluster.label}"`);

      return;
    }

    case 'removeIdea': {
      const idea = transaction.touchIdea(transaction.idea(action.idea));

      for (const link of board.links.filter((candidate) => candidate.from === idea.id || candidate.to === idea.id)) {
        transaction.removeLinkById(link.id);
      }

      board.ideas = board.ideas.filter((candidate) => candidate.id !== idea.id);
      summaries.push(`removed "${idea.label}" entirely`);

      return;
    }

    default:
      applyDecisionAction(transaction, action);
  }
}

function applyAndRecordSketchAction(transaction: Transaction, action: SketchAction): void {
  try {
    const event = applySketchAction(transaction, action);

    if (!event) return;
    const summary = SketchWordingUtil.eventSentence(event);
    const isRequest = event.kind === 'modellingRequested' || event.kind === 'changeAsked';
    const target = isRequest ? transaction.requests : transaction.summaries;

    if (!target.includes(summary)) target.push(summary);
  } catch (error) {
    if (error instanceof SketchRefusedError) throw new BoardActionError(SketchWordingUtil.refusalSentence(error.refusal));

    throw error;
  }
}

function requireRoomInPossibilities(board: Board): void {
  const count = board.ideas.filter((idea) => idea.place === 'arrived').length;

  if (count >= possibilitiesLimit) {
    throw new BoardActionError(`The possibilities row holds ${possibilitiesLimit}: pull one in or drop one before adding another`);
  }
}

function nextRank(board: Board): number {
  return Math.max(0, ...board.ideas.filter((idea) => idea.place === 'arrived').map((idea) => idea.rank ?? 0)) + 1;
}

function ensureCluster(transaction: Transaction, label: string): Cluster {
  const existing = transaction.board.clusters.find((cluster) => sameText(cluster.label, label));

  if (existing) return existing;

  const cluster: Cluster = {
    id:       uniqueIdentifier(`cluster-${slugify(label)}`, transaction.board.clusters.map((candidate) => candidate.id)),
    label:    label.trim(),
    folded:   false,
    revision: 0,
  };

  transaction.touch('cluster', cluster.id);
  transaction.board.clusters.push(cluster);

  return cluster;
}

function describeMove(label: string, from: IdeaPlace, to: IdeaPlace): string {
  if (to === 'board' && from === 'arrived') return `pulled "${label}" into the board`;

  if (to === 'board') return `restored "${label}" to the board from ${placeTitles[from].toLowerCase()}`;

  return `moved "${label}" to ${placeTitles[to].toLowerCase()}`;
}

function entityList(board: Board, kind: EntityKind): Entity[] {
  if (kind === 'idea') return board.ideas;

  if (kind === 'decision') return board.decisions;

  if (kind === 'link') return board.links;

  if (kind === 'sketch') return board.sketches;

  return board.clusters;
}

function touchedIds(transaction: Transaction, kind: EntityKind): string[] {
  return [...transaction.beforeImages.keys()].map(splitEntityKey).flatMap(([touchedKind, id]) => (touchedKind === kind ? [id] : []));
}

function splitEntityKey(key: EntityKey): [EntityKind, string] {
  const separatorIndex = key.indexOf(':');

  // SAFETY: every key is built as `${kind}:${id}` from an EntityKind, so the part before the first colon is one.
  return [key.slice(0, separatorIndex) as EntityKind, key.slice(separatorIndex + 1)];
}

function findByReference<Item extends { id: string }>(items: Item[], reference: Reference, labelOf: (item: Item) => string) {
  const text = String(reference ?? '');

  return items.find((item) => item.id === text) ?? items.find((item) => sameText(labelOf(item), text));
}

/** Request bodies arrive as JSON from curl, so a field typed as text may still be missing or not a string. */
export function requireText(value: string | null | undefined, fieldName: string): string {
  const text = value === null || value === undefined ? '' : String(value).trim();

  if (text === '') throw new BoardActionError(`"${fieldName}" must be a non-empty text`);

  return text;
}

function sameText(first: string, second: string): boolean {
  return first.trim().toLowerCase() === second.trim().toLowerCase();
}

function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'idea';
}

function uniqueIdentifier(base: string, takenIdentifiers: string[]): string {
  const taken = new Set(takenIdentifiers);

  if (!taken.has(base)) return base;
  let suffix = 2;

  while (taken.has(`${base}-${suffix}`)) suffix += 1;

  return `${base}-${suffix}`;
}

const linkWords: Record<LinkKind, string> = { buildsOn: 'builds on', pullsAgainst: 'pulls against', alternativeTo: 'is an alternative to' };

function linkIdentifier(fromId: string, kind: LinkKind, toId: string): string {
  const kindSlug: Record<LinkKind, string> = { buildsOn: 'builds-on', pullsAgainst: 'pulls-against', alternativeTo: 'alternative-to' };

  return `${fromId}--${kindSlug[kind]}--${toId}`;
}
