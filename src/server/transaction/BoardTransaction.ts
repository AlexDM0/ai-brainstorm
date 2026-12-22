import type { Author, Board, Decision, HistoryKind, Idea, Reference } from '../../shared/board.ts';
import type { BeforeImages, Entity, EntityKey, EntityKind } from './@types/EntityTypes.ts';
import { BoardActionError } from './BoardActionError.ts';
import { followIdeaMerges } from './FollowIdeaMerges.ts';
import { onOneLine } from './OnOneLine.ts';
import { EntityUtil } from './utils/EntityUtil.ts';
import { LabelUtil } from './utils/LabelUtil.ts';

const HISTORY_ENTRIES_KEPT = 300;
const REMOVALS_KEPT = 500;

/** Applies a list of actions to a working copy, recording what each touched, so the whole list lands or none of it. */
export class BoardTransaction {
  readonly board:                    Board;
  readonly summaries:                string[] = [];
  private readonly requestSummaries: string[] = [];
  private readonly touched = new Map<EntityKey, Entity | null>();

  constructor(private readonly original: Board, readonly actor: Author) {
    this.board = structuredClone(original);
  }

  /** The revision this transaction will commit as. */
  get nextRevision(): number {
    return this.original.revision + 1;
  }

  get beforeImages(): BeforeImages {
    return this.touched;
  }

  /** Summaries of requests to Claude, kept apart so a watcher can wake Claude for these alone. */
  get requests(): readonly string[] {
    return this.requestSummaries;
  }

  addRequest(summary: string): void {
    this.requestSummaries.push(onOneLine(summary));
  }

  touch(kind: EntityKind, id: string): void {
    const key = EntityUtil.keyOf(kind, id);

    if (this.touched.has(key)) return;
    const existing = EntityUtil.listOf(this.original, kind).find((entity) => entity.id === id);
    this.touched.set(key, existing ? structuredClone(existing) : null);
  }

  touchedIds(kind: EntityKind): string[] {
    return [...this.touched.keys()].map(EntityUtil.kindAndIdOf).flatMap(([touchedKind, id]) => (touchedKind === kind ? [id] : []));
  }

  idea(reference: Reference): Idea {
    const idea = LabelUtil.findByReference(this.board.ideas, reference);

    if (!idea) throw new BoardActionError(`No idea matches "${reference}"`);

    return idea;
  }

  touchedIdea(reference: Reference): Idea {
    const idea = this.idea(reference);
    this.touch('idea', idea.id);

    return idea;
  }

  findDecision(reference: string): Decision | undefined {
    return this.board.decisions.find((candidate) => candidate.id.toLowerCase() === String(reference).trim().toLowerCase());
  }

  decision(reference: string): Decision {
    const decision = this.findDecision(reference);

    if (!decision) throw new BoardActionError(`No decision ${reference}`);

    return decision;
  }

  touchedDecision(reference: string): Decision {
    const decision = this.decision(reference);
    this.touch('decision', decision.id);

    return decision;
  }

  /** Gives what was touched the new revision, lists what is gone and writes the history: together these are one change. */
  commit(summaries: string[]): Board {
    const board = this.board;
    board.revision = this.nextRevision;
    followIdeaMerges(this.original, board);

    for (const [kind, id] of [...this.touched.keys()].map(EntityUtil.kindAndIdOf)) {
      const entity = EntityUtil.listOf(board, kind).find((candidate) => candidate.id === id);

      if (entity) {
        entity.revision = board.revision;
        board.removals = board.removals.filter((removal) => removal.kind !== kind || removal.id !== id);
      } else {
        board.removals.push({ kind, id, revision: board.revision });
      }
    }

    this.addToHistory(summaries, 'change');
    this.addToHistory(this.requests, 'request');
    board.history = board.history.slice(-HISTORY_ENTRIES_KEPT);
    this.forgetOldRemovals();

    return board;
  }

  private forgetOldRemovals(): void {
    const { board } = this;
    const forgotten = board.removals.slice(0, -REMOVALS_KEPT).filter(({ kind }) => kind === 'idea' || kind === 'cluster');

    if (forgotten.length > 0) board.forgottenIds = [...new Set([...(board.forgottenIds ?? []), ...forgotten.map(({ id }) => id)])];
    board.removals = board.removals.slice(-REMOVALS_KEPT);
  }

  private addToHistory(summaries: readonly string[], kind: HistoryKind): void {
    for (const summary of summaries) this.board.history.push({ revision: this.board.revision, actor: this.actor, summary, kind });
  }
}
