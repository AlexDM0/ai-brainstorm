import { type Action, type ActionResult, type Author, type Board, type ChangesSince, type ServedChanges, type UndoResult, emptyBoard } from '../../shared/board.ts';
import { BoardIngestion } from '../adapters/board-file/BoardIngestion.ts';
import { writeBoardFile } from '../adapters/board-file/WriteBoardFile.ts';
import { decidingUndoStepFor, decidingWentOnSince, undoDecidingStep } from '../decide/DecidingUndo.ts';
import { requestIsAcceptedAlready } from '../model/SketchActions.ts';
import { SketchSourceHistory } from '../model/SketchSourceHistory.ts';
import { sketchUndoStepFor, undoSketchStep } from '../model/SketchUndo.ts';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import { BoardTransaction } from '../transaction/BoardTransaction.ts';
import { applyAction } from './ApplyAction.ts';
import { changesSince } from './ChangesSince.ts';
import { restoreEntities } from './RestoreEntities.ts';
import { UndoHistory } from './UndoHistory.ts';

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
    // Starting the step is not an edit: undoing it would leave the Model tab without a sketch.
    const isUndoable = actor === 'owner' && (transaction.beforeImages.size > 0 || deciding !== null) && !actions.some((action) => action.type === 'startModelling');

    if (typingContinues) {
      this.extendTypingUndo(typedSketchId, actor);
    } else if (isUndoable) {
      this.undoHistory.add({
        summary:      everySummary.join('; '),
        beforeImages: transaction.beforeImages,
        sketches:     sketchUndoStepFor(boardBefore.sketches, this.board.sketches, touchedSketchIds),
        deciding,
      });
    }

    this.tellListeners();

    return { revision: this.board.revision, summaries: everySummary };
  }

  /** Restores what the owner's last action touched to how it was before that action; in a sketch, later changes stay. */
  undo(): UndoResult {
    const step = this.undoHistory.last();

    if (!step) throw new BoardActionError('Nothing to undo');
    const transaction = new BoardTransaction(this.board, 'owner');
    const decidingWentOn = step.deciding !== null && decidingWentOnSince(this.board, step.deciding);
    // Sketches are undone line by line.
    restoreEntities(transaction, step.beforeImages, decidingWentOn ? ['sketch', 'decision'] : ['sketch']);

    if (step.deciding && !decidingWentOn) undoDecidingStep(transaction.board, step.deciding);
    const keptIn = undoSketchStep(transaction, step.sketches);
    const leftAsIs = whatStayed(keptIn, decidingWentOn);
    const undone = transaction.beforeImages.size > 0 || leftAsIs.length === 0;

    const summaries = [
      undone
        ? `undid: ${[step.summary, ...leftAsIs.map(({ note }) => note)].join('; ')}`
        : `could not undo, because ${leftAsIs.map(({ reason }) => reason).join(' and ')}: ${step.summary}`,
    ];

    this.commit(transaction, summaries);
    this.undoHistory.removeLast();
    this.tellListeners();

    return { revision: this.board.revision, summaries, undone, keptIn };
  }

  private isTyping(sketchId: string, actor: Author): boolean {
    const typing = this.typing;

    return typing?.sketchId === sketchId && typing.actor === actor && this.board.history.at(-1)?.revision === typing.revision;
  }

  private extendTypingUndo(sketchId: string, actor: Author): void {
    const sketch = this.board.sketches.find((candidate) => candidate.id === sketchId);

    if (actor === 'owner' && sketch) this.undoHistory.extendLast(sketch);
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

/** What an undo leaves alone since it changed after the action: a note for an undo in part, a reason for one that did nothing. */
function whatStayed(sketchNames: string[], decidingWentOn: boolean): { note: string; reason: string }[] {
  const names = sketchNames.map((name) => `"${name}"`).join(', ');
  const sketches = { note: `kept what changed since in ${names}`, reason: `${names} changed since` };
  const decisions = { note: 'kept the decisions, because deciding went on since', reason: 'deciding went on since' };

  return [...(names ? [sketches] : []), ...(decidingWentOn ? [decisions] : [])];
}
