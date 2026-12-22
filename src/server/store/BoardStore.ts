import { type Action, type ActionResult, type Author, type Board, type ChangesSince, type ServedChanges, type UndoResult, emptyBoard } from '../../shared/board.ts';
import { BoardIngestion } from '../adapters/board-file/BoardIngestion.ts';
import { writeBoardFile } from '../adapters/board-file/WriteBoardFile.ts';
import { decidingUndoStepFor, decidingWentOnSince, undoDecidingStep } from '../decide/DecidingUndo.ts';
import { requestIsAcceptedAlready } from '../model/SketchActions.ts';
import { SketchSourceHistory } from '../model/SketchSourceHistory.ts';
import { sketchUndoStepFor, undoSketchStep } from '../model/SketchUndo.ts';
import type { BeforeImages } from '../transaction/@types/EntityTypes.ts';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import { BoardTransaction } from '../transaction/BoardTransaction.ts';
import { EntityUtil } from '../transaction/utils/EntityUtil.ts';
import type { ImagesByEntity } from './@types/UndoTypes.ts';
import { applyAction } from './ApplyAction.ts';
import { changesSince } from './ChangesSince.ts';
import { restoreEntities } from './RestoreEntities.ts';
import { UndoHistory } from './UndoHistory.ts';
import { undoSentence } from './UndoWording.ts';

/** The last history entry, while it is typing in one sketch that a next edit can join. */
interface Typing {
  actor:    Author;
  sketchId: string;
  revision: number;
}

/** The one board of this server: every change goes through it, into the file and on to the listeners. */
export class BoardStore {
  private board:                   Board;
  private readonly undoHistory = new UndoHistory();
  private readonly listeners = new Set<(board: Board) => void>();
  private typing:                  Typing | null = null;
  private readonly sketchSources = new SketchSourceHistory();
  private readonly fileWasMissing: boolean;
  /** Which board this store opened, when, and the revision it had then. */
  readonly opened:                 ServedChanges['opened'];

  constructor(private readonly filePath: string, initialTopic: string) {
    const storedBoard = new BoardIngestion(filePath).read();
    this.board = storedBoard ?? emptyBoard(initialTopic);
    this.fileWasMissing = storedBoard === null;
    this.opened = { boardFile: filePath, revision: this.board.revision, at: Date.now() };
    this.sketchSources.remember(this.board.sketches, this.board.revision);
  }

  /** Apart from opening the board, so a server that cannot start leaves no file of a new board behind. */
  createMissingFile(): void {
    if (this.fileWasMissing) writeBoardFile(this.filePath, this.board);
  }

  current(): Board {
    return this.board;
  }

  canUndo(): boolean {
    return !this.undoHistory.isEmpty();
  }

  subscribe(listener: (board: Board) => void): () => void {
    this.listeners.add(listener);

    return () => this.listeners.delete(listener);
  }

  changesSince(since: number): ChangesSince {
    return changesSince(this.board, since);
  }

  apply(actions: Action[], actor: Author): ActionResult {
    if (actions.length === 0) throw new BoardActionError('No actions given');

    if (requestIsAcceptedAlready(this.board.sketches, actions)) return { revision: this.board.revision, summaries: [] };
    const transaction = new BoardTransaction(this.board, actor);

    for (const action of actions) applyAction(transaction, this.sketchSources, action);
    const boardBefore = this.board;
    const touchedSketchIds = transaction.touchedIds('sketch');
    const typedSketchId = actions.every((action) => action.type === 'editSketch') && touchedSketchIds.length === 1 ? touchedSketchIds[0] : undefined;
    const typingContinues = typedSketchId !== undefined && this.isTyping(typedSketchId, actor);

    if (typingContinues) transaction.board.history.pop();
    this.commit(transaction, transaction.summaries);

    if (typedSketchId !== undefined) this.typing = { actor, sketchId: typedSketchId, revision: this.board.revision };
    const everySummary = [...transaction.summaries, ...transaction.requests];
    const deciding = decidingUndoStepFor(boardBefore, this.board, transaction.touchedIds('decision'));
    // A new point in focus is undone with the rest of an action, but is no edit by itself.
    const isEdit = transaction.beforeImages.size > 0 || boardBefore.decisionsStarted !== this.board.decisionsStarted;
    // Starting the step is not an edit either: undoing it would leave the Model tab without a sketch.
    const isUndoable = actor === 'owner' && isEdit && !actions.some((action) => action.type === 'startModelling');

    if (typingContinues) {
      this.extendTypingUndo(typedSketchId, actor);
    } else if (isUndoable) {
      this.undoHistory.add({
        revision: this.board.revision,
        summary:  everySummary.join('; '),
        images:   imagesOf(transaction.beforeImages, this.board),
        sketches: sketchUndoStepFor(boardBefore.sketches, this.board.sketches, touchedSketchIds),
        deciding,
      });
    }

    if (actor === 'claude') this.undoHistory.rememberRemoved([...imagesOf(transaction.beforeImages, this.board)].flatMap(([key, { after }]) => (after ? [] : [key])));

    this.tellListeners();

    return { revision: this.board.revision, summaries: everySummary };
  }

  /** Takes back what the owner's last action did, and nothing that changed since. With a revision, only when that action made it. */
  undo(revision?: number): UndoResult {
    const step = this.undoHistory.last();

    if (revision !== undefined && step?.revision !== revision) {
      throw new BoardActionError(this.undoHistory.has(revision) ? 'This is not your last change any more; undo the later ones first' : 'This change cannot be undone, or it was undone already');
    }

    if (!step) throw new BoardActionError('Nothing to undo');
    const transaction = new BoardTransaction(this.board, 'owner');
    const decidingWentOn = step.deciding !== null && decidingWentOnSince(this.board, step.deciding);
    // Sketches are undone line by line.
    const entityStays = restoreEntities(transaction, { images: step.images, removedSince: step.removedSince, leftKinds: decidingWentOn ? ['sketch', 'decision'] : ['sketch'] });
    const decisionsStay = decidingWentOn || (entityStays.some(({ kind }) => kind === 'decision') && transaction.touchedIds('decision').length === 0);

    if (step.deciding && !decisionsStay) undoDecidingStep(transaction.board, step.deciding);
    const sketchStays = undoSketchStep(transaction, step.sketches).map((name) => ({ name, reason: 'changedSince' as const }));
    const stays = [...entityStays, ...sketchStays];
    const undone = transaction.beforeImages.size > 0 || (stays.length === 0 && !decidingWentOn);
    const summaries = [undoSentence({ summary: step.summary, undone, stays, decidingWentOn })];

    this.commit(transaction, summaries);
    this.undoHistory.removeLast();
    // What stays away is not what an earlier step knew, also when Claude made one with the same id.
    this.undoHistory.rememberRemoved([...step.images].flatMap(([key, { before, after }]) => (before && !after && !transaction.beforeImages.has(key) ? [key] : [])));
    this.tellListeners();

    return { revision: this.board.revision, summaries, undone, keptIn: stays.map(({ name }) => name) };
  }

  private isTyping(sketchId: string, actor: Author): boolean {
    const typing = this.typing;

    return typing?.sketchId === sketchId && typing.actor === actor && this.board.history.at(-1)?.revision === typing.revision;
  }

  private extendTypingUndo(sketchId: string, actor: Author): void {
    const sketch = this.board.sketches.find((candidate) => candidate.id === sketchId);

    if (actor === 'owner' && sketch) this.undoHistory.extendLast(sketch, this.board.revision);
  }

  /** Writes first: when that fails, nothing in memory has changed yet. */
  private commit(transaction: BoardTransaction, summaries: string[]): void {
    const board = transaction.commit(summaries);
    writeBoardFile(this.filePath, board);
    this.sketchSources.remember(board.sketches, board.revision);
    this.board = board;
  }

  /** Comes after the undo history is up to date, since a listener asks whether there is something to undo. */
  private tellListeners(): void {
    for (const listener of this.listeners) listener(this.board);
  }
}

/** No commit changes a board that was the current one, so what it holds stays as the action left it. */
function imagesOf(beforeImages: BeforeImages, boardAfter: Board): ImagesByEntity {
  return new Map([...beforeImages].map(([key, before]) => {
    const [kind, id] = EntityUtil.kindAndIdOf(key);

    return [key, { before, after: EntityUtil.listOf(boardAfter, kind).find((entity) => entity.id === id) ?? null }];
  }));
}
