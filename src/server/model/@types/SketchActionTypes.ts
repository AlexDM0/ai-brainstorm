import type { Action, Author, Board } from '../../../shared/board.ts';

export type SketchActionType =
  | 'startModelling' | 'addSketch' | 'renameSketch' | 'duplicateSketch' | 'removeSketch' | 'editSketch' | 'sayAboutSketch'
  | 'proposeSketchChange' | 'keepSketchChange' | 'undoSketchChange';

export type SketchAction = Extract<Action, { type: SketchActionType }>;

/** The code name of each sketch, by sketch id. */
export type CodeNames = ReadonlyMap<string, string>;

/** A source as a sender knew it, and the revision from which others may have changed the sketch. */
export interface KnownSource {
  source:   string;
  revision: number;
}

/** An edit as it was sent. It holds what the edits before it changed, so none of those may land after it. */
export interface SentEdit {
  source:         string;
  basedOn:        number;
  earlierEditIds: string[];
}

/** `revision` is the one of the sketch after it took the edit in. */
export interface AcceptedEdit extends SentEdit {
  revision: number;
}

/** The part of the store's transaction that sketch actions need. */
export interface SketchTransaction {
  readonly board: Board;
  readonly actor: Author;
  touch(kind: 'sketch', id: string): void;
  /** The source a reader saw at that revision; null when it is no longer remembered. */
  sourceAt(sketchId: string, revision: number): string | null;
  /** The code names a reader saw at that revision, without the sketches of which it is no longer remembered. */
  codeNamesAt(revision: number): CodeNames;
  /** The code names of which it is unknown what sketch they meant to a reader of this sketch at that revision. */
  sharedCodeNamesAt(sketchId: string, revision: number): ReadonlySet<string>;
  rememberEdit(editId: string, edit: SentEdit): void;
  /** What an accepted edit held, without what other actions of its request made of it; null when it is no longer remembered. */
  acceptedEdit(editId: string): AcceptedEdit | null;
  /** An edit that was sent after this one landed already. */
  editIsReplaced(editId: string): boolean;
}

/** The part that an undo needs: it takes out what is on the board now. */
export type SketchUndoTransaction = Pick<SketchTransaction, 'board' | 'touch'>;

/** What a sketch action did, for the history. */
export type SketchEvent =
  | { kind: 'modellingRequested' }
  | { kind: 'modellingStarted' }
  | { kind: 'modellingReopened' }
  | { kind: 'sketchAdded'; name: string; id: string }
  | { kind: 'sketchRenamed'; from: string; to: string; codeName: string; codeNameIsKept: boolean }
  | { kind: 'sketchDuplicated'; name: string; copyName: string; copyId: string }
  | { kind: 'sketchRemoved'; name: string }
  | { kind: 'sketchEdited'; name: string }
  | { kind: 'changeAsked'; change: string; sketchId: string; name: string; about: string | null; said: string }
  | { kind: 'changeProposed'; change: string; name: string; result: string; isMerged: boolean }
  | { kind: 'changeKept'; change: string; name: string }
  | { kind: 'changeUndone'; change: string; name: string; modelsThatStay: string[] };

/** Why a sketch action is refused. */
export type SketchRefusal =
  | { reason: 'textMissing'; field: string }
  | { reason: 'textEmpty'; field: string }
  | { reason: 'revisionInvalid'; revision: number }
  | { reason: 'revisionStale'; name: string; basedOn: number; revision: number }
  | { reason: 'editReplaced'; name: string }
  | { reason: 'modellingNotStarted' }
  | { reason: 'sketchUnknown'; reference: string }
  | { reason: 'sketchAmbiguous'; reference: string; ids: string[] }
  | { reason: 'changeUnknown'; change: string }
  | { reason: 'changeInOtherSketch'; change: string; name: string }
  | { reason: 'changeNotWaiting'; change: string }
  | { reason: 'changeNotProposed'; change: string }
  | { reason: 'nothingChanged'; name: string };
