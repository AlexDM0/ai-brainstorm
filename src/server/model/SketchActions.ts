import { sketchCodeName } from '../../lib/model-language/ModelLanguageInterface.ts';
import { changedLines, mergeSources, revertLines, withLineFeeds } from '../../lib/source-lines/SourceLinesInterface.ts';
import type { Action, Board, Sketch, SketchChange } from '../../shared/board.ts';
import type { KnownSource, SketchAction, SketchActionType, SketchEvent, SketchTransaction } from './@types/SketchActionTypes.ts';
import { changeCodeName } from './ChangeCodeName.ts';
import { SketchRefusedError } from './SketchRefusedError.ts';
import { SketchContentUtil } from './utils/SketchContentUtil.ts';
import { SketchNameUtil } from './utils/SketchNameUtil.ts';

const SKETCH_ACTION_TYPES: Record<SketchActionType, true> = {
  startModelling:      true,
  addSketch:           true,
  renameSketch:        true,
  duplicateSketch:     true,
  removeSketch:        true,
  editSketch:          true,
  sayAboutSketch:      true,
  proposeSketchChange: true,
  keepSketchChange:    true,
  undoSketchChange:    true,
};

const ACCEPTED_EDIT_IDS_PER_SKETCH = 20;

export function isSketchAction(action: Action): action is SketchAction {
  return Object.keys(SKETCH_ACTION_TYPES).includes(action.type);
}

/** A sender that lost the answer sends the same request again; a request lands whole, so one accepted edit tells for all of it. */
export function requestIsAcceptedAlready(sketches: Sketch[], actions: Action[]): boolean {
  const acceptedEditIds = new Set(sketches.flatMap((sketch) => sketch.acceptedEditIds));

  return actions.some((action) => action.type === 'editSketch' && action.editId !== undefined && acceptedEditIds.has(action.editId));
}

export function requireModellingStarted(board: Board): void {
  if (!board.modelStarted) throw new SketchRefusedError({ reason: 'modellingNotStarted' });
}

/** Changes the transaction's board and tells what happened; null when the action changes nothing. */
export function applySketchAction(transaction: SketchTransaction, action: SketchAction): SketchEvent | null {
  const board = transaction.board;

  if (action.type !== 'startModelling') requireModellingStarted(board);

  switch (action.type) {
    case 'startModelling': {
      const wasStarted = board.modelStarted;
      board.modelStarted = true;
      board.phase = 'model';

      if (board.sketches.length === 0) addSketch(transaction, SketchNameUtil.defaultName([]), '');

      if (wasStarted) return { kind: 'modellingReopened' };

      return { kind: transaction.actor === 'owner' ? 'modellingRequested' : 'modellingStarted' };
    }

    case 'addSketch': {
      const name = action.name === undefined ? SketchNameUtil.defaultName(board.sketches) : filledText(action.name, 'name');
      const sketch = addSketch(transaction, name, action.source === undefined ? '' : sourceText(action.source));

      return { kind: 'sketchAdded', name, id: sketch.id };
    }

    case 'renameSketch': {
      const sketch = sketchFor(transaction, action.sketch);
      const from = sketch.name;
      const to = filledText(action.name, 'name');

      if (to === from) return null;
      transaction.touch('sketch', sketch.id);
      sketch.name = to;
      const codeName = sketchCodeName(to);
      const codeNameIsKept = codeName === '' || board.sketches.some((other) => other !== sketch && other.codeName === codeName);

      if (!codeNameIsKept) changeCodeName(transaction, sketch, codeName);

      return { kind: 'sketchRenamed', from, to, codeName: sketch.codeName, codeNameIsKept };
    }

    case 'duplicateSketch': {
      const original = sketchFor(transaction, action.sketch);
      const copy = addSketch(transaction, SketchNameUtil.copyName(original.name, board.sketches), original.source);

      return { kind: 'sketchDuplicated', name: original.name, copyName: copy.name, copyId: copy.id };
    }

    case 'removeSketch': {
      const sketch = sketchFor(transaction, action.sketch);
      transaction.touch('sketch', sketch.id);
      board.sketches = board.sketches.filter((other) => other !== sketch);

      return { kind: 'sketchRemoved', name: sketch.name };
    }

    case 'editSketch': {
      const sketch = sketchFor(transaction, action.sketch);
      const givenSource = sourceText(action.source);
      const editId = action.editId === undefined ? undefined : filledText(action.editId, 'editId');
      requireKnownRevision(transaction, action.basedOn);

      if (editId !== undefined && transaction.editIsReplaced(editId)) throw new SketchRefusedError({ reason: 'editReplaced', name: sketch.name });
      // A sketch keeps its revision until the request commits, so one request can change it twice from the same revision.
      const isCurrent = action.basedOn >= sketch.revision;
      const currentSource = action.follows ? followedSource(transaction, sketch, givenSource, action.basedOn) : givenSource;
      const source = isCurrent ? currentSource : mergedEdit(transaction, sketch, givenSource, action.basedOn, action.follows);

      if (editId !== undefined) {
        sketch.acceptedEditIds = withAcceptedEditId(sketch.acceptedEditIds, editId);
        transaction.rememberEdit(editId, { source: givenSource, basedOn: action.basedOn, earlierEditIds: [...(action.follows ?? []), ...(action.replaces ?? [])] });
      }

      if (source === sketch.source) return null;
      transaction.touch('sketch', sketch.id);
      sketch.source = source;

      return { kind: 'sketchEdited', name: sketch.name };
    }

    case 'sayAboutSketch': {
      const sketch = sketchFor(transaction, action.sketch);
      const said = filledText(action.said, 'said');
      const about = action.about === undefined || action.about === null ? null : filledText(action.about, 'about');
      transaction.touch('sketch', sketch.id);
      const change: SketchChange = { id: nextChangeId(transaction), said, about, state: 'waiting', result: null, added: [], removed: [] };
      sketch.changes.push(change);

      return { kind: 'changeAsked', change: change.id, sketchId: sketch.id, name: sketch.name, about, said };
    }

    case 'proposeSketchChange': {
      const sketch = sketchFor(transaction, action.sketch);
      const givenSource = sourceText(action.source);
      const result = filledText(action.result, 'result');
      requireKnownRevision(transaction, action.basedOn);
      const isMerged = action.basedOn < sketch.revision;
      const source = isMerged ? mergedProposal(transaction, sketch, givenSource, action.basedOn) : followedSource(transaction, sketch, givenSource, action.basedOn);
      const answered = action.change === undefined ? null : waitingChange(transaction, sketch, action.change);

      if (!answered && source === sketch.source) throw new SketchRefusedError({ reason: 'nothingChanged', name: sketch.name });
      transaction.touch('sketch', sketch.id);
      const proposal = { state: 'proposed', result, ...changedLines(sketch.source, source) } as const;
      const change: SketchChange = answered ?? { id: nextChangeId(transaction), said: null, about: null, ...proposal };

      if (answered) Object.assign(answered, proposal);
      else sketch.changes.push(change);
      sketch.source = source;

      return { kind: 'changeProposed', change: change.id, name: sketch.name, result, isMerged };
    }

    case 'keepSketchChange': {
      const { sketch, change } = proposedChange(transaction, action.change);
      transaction.touch('sketch', sketch.id);
      change.state = 'kept';

      return { kind: 'changeKept', change: change.id, name: sketch.name };
    }

    case 'undoSketchChange': {
      const { sketch, change } = proposedChange(transaction, action.change);
      transaction.touch('sketch', sketch.id);
      sketch.source = revertLines(sketch.source, change.added, change.removed);
      change.state = 'undone';

      return { kind: 'changeUndone', change: change.id, name: sketch.name };
    }
  }
}

function addSketch(transaction: SketchTransaction, name: string, source: string): Sketch {
  const board = transaction.board;

  const sketch: Sketch = {
    id:              nextSketchId(transaction, name),
    name,
    codeName:        SketchNameUtil.freeCodeName(name, board.sketches),
    source,
    changes:         [],
    revision:        0,
    acceptedEditIds: [],
  };

  transaction.touch('sketch', sketch.id);
  board.sketches.push(sketch);

  return sketch;
}

function withAcceptedEditId(acceptedEditIds: string[], editId: string): string[] {
  return [...acceptedEditIds.filter((accepted) => accepted !== editId), editId].slice(-ACCEPTED_EDIT_IDS_PER_SKETCH);
}

function nextSketchId(transaction: SketchTransaction, name: string): string {
  const removedIds = transaction.board.removals.filter((removal) => removal.kind === 'sketch').map((removal) => removal.id);

  return SketchNameUtil.freeId(name, new Set([...transaction.board.sketches.map((sketch) => sketch.id), ...removedIds]));
}

function nextChangeId(transaction: SketchTransaction): string {
  transaction.board.sketchChangeCount += 1;

  return `M${transaction.board.sketchChangeCount}`;
}

function sketchFor(transaction: SketchTransaction, givenReference: string): Sketch {
  const reference = filledText(givenReference, 'sketch');
  const sketches = transaction.board.sketches;
  const byId = sketches.find((sketch) => sketch.id === reference);

  if (byId) return byId;
  const [first, ...others] = sketches.filter((sketch) => sketch.name.trim().toLowerCase() === reference.toLowerCase());

  if (!first) throw new SketchRefusedError({ reason: 'sketchUnknown', reference });

  if (others.length > 0) throw new SketchRefusedError({ reason: 'sketchAmbiguous', reference, ids: [first, ...others].map((sketch) => sketch.id) });

  return first;
}

function findChange(transaction: SketchTransaction, givenId: string) {
  const id = filledText(givenId, 'change');

  for (const sketch of transaction.board.sketches) {
    const change = sketch.changes.find((candidate) => candidate.id.toLowerCase() === id.toLowerCase());

    if (change) return { sketch, change };
  }

  throw new SketchRefusedError({ reason: 'changeUnknown', change: id });
}

function waitingChange(transaction: SketchTransaction, sketch: Sketch, id: string): SketchChange {
  const found = findChange(transaction, id);

  if (found.sketch !== sketch) throw new SketchRefusedError({ reason: 'changeInOtherSketch', change: found.change.id, name: sketch.name });

  if (found.change.state !== 'waiting') throw new SketchRefusedError({ reason: 'changeNotWaiting', change: found.change.id });

  return found.change;
}

function proposedChange(transaction: SketchTransaction, id: string) {
  const found = findChange(transaction, id);

  if (found.change.state !== 'proposed') throw new SketchRefusedError({ reason: 'changeNotProposed', change: found.change.id });

  return found;
}

function requireKnownRevision(transaction: SketchTransaction, basedOn: number): void {
  const boardRevision = transaction.board.revision;

  if (!Number.isInteger(basedOn) || basedOn < 0 || basedOn > boardRevision) {
    throw new SketchRefusedError({ reason: 'revisionInvalid', revision: boardRevision });
  }
}

function staleRevision(sketch: Sketch, basedOn: number): SketchRefusedError {
  return new SketchRefusedError({ reason: 'revisionStale', name: sketch.name, basedOn, revision: sketch.revision });
}

/** User may type without a pause, so a proposal on an older source is merged unless both sides changed the same lines. */
function mergedProposal(transaction: SketchTransaction, sketch: Sketch, givenSource: string, basedOn: number): string {
  const merged = mergedSource(transaction, sketch, givenSource, sourceReadAt(transaction, sketch, basedOn));

  if (merged === null) throw staleRevision(sketch, basedOn);

  return merged;
}

/** A closing page cannot tell which of its earlier edits landed, nor merge what it did not hear of. */
function mergedEdit(transaction: SketchTransaction, sketch: Sketch, givenSource: string, basedOn: number, follows: string[] | undefined): string {
  if (!follows) throw staleRevision(sketch, basedOn);
  const merged = mergedSource(transaction, sketch, givenSource, sourceGrownFrom(transaction, sketch, follows, basedOn, transaction.board.revision));

  if (merged === null) throw staleRevision(sketch, basedOn);

  return merged;
}

/**
 * What an edit on `basedOn` grew from: the last of its earlier edits that landed up to `landedBy`, or else what its sender
 * read. An edit holds all that the ones before it changed.
 */
function sourceGrownFrom(transaction: SketchTransaction, sketch: Sketch, earlierEditIds: string[], basedOn: number, landedBy: number): KnownSource | null {
  const landedEditId = sketch.acceptedEditIds
    .filter((editId) => earlierEditIds.includes(editId) && (transaction.acceptedEdit(editId)?.revision ?? 0) <= landedBy)
    .at(-1);

  return landedEditId === undefined ? sourceReadAt(transaction, sketch, basedOn) : editSeenAt(transaction, sketch, landedEditId, basedOn);
}

/** An edit as its sender had it after reading the sketch at that revision, which did not hold the edit yet: merged with what others changed. */
function editSeenAt(transaction: SketchTransaction, sketch: Sketch, editId: string, revision: number): KnownSource | null {
  const edit = transaction.acceptedEdit(editId);

  if (edit === null) return null;

  if (edit.basedOn >= revision) return { source: edit.source, revision };
  const base = sourceGrownFrom(transaction, sketch, edit.earlierEditIds, edit.basedOn, revision);
  const read = sourceReadAt(transaction, sketch, revision);

  if (base === null || read === null) return null;
  const codeNamesThen = transaction.codeNamesAt(edit.basedOn);
  const codeNamesSeen = transaction.codeNamesAt(revision);
  const followed = (source: string) => SketchContentUtil.sourceWithCodeNames(source, sketch.id, codeNamesThen, codeNamesSeen);

  return { source: mergeSources(followed(base.source), read.source, followed(edit.source)), revision };
}

function sourceReadAt(transaction: SketchTransaction, sketch: Sketch, revision: number): KnownSource | null {
  const source = transaction.sourceAt(sketch.id, revision);

  return source === null ? null : { source, revision };
}

/** The sketch with what changed from `known` to the given source; null when that cannot be told without losing either side. */
function mergedSource(transaction: SketchTransaction, sketch: Sketch, givenSource: string, known: KnownSource | null): string | null {
  if (known === null) return null;

  for (const codeName of transaction.sharedCodeNamesAt(sketch.id, known.revision)) {
    if (SketchContentUtil.refersTo(givenSource, codeName)) return null;
  }

  const codeNamesThen = transaction.codeNamesAt(known.revision);
  const codeNamesNow = SketchContentUtil.codeNamesOf(transaction.board.sketches);

  const followed = (source: string) => SketchContentUtil.sourceWithCodeNames(source, sketch.id, codeNamesThen, codeNamesNow);
  const base = followed(known.source);
  const given = followed(givenSource);
  const merged = mergeSources(base, sketch.source, given);

  return holdsTheSameLines(merged, mergeSources(base, given, sketch.source)) ? merged : null;
}

/**
 * The rename of a sketch that this one does not refer to leaves its revision as it was, so a current `basedOn` does not tell
 * if Claude, or a page that closes, knew the new name. A name that is in use again may be meant as it stands.
 */
function followedSource(transaction: SketchTransaction, sketch: Sketch, source: string, basedOn: number): string {
  const codeNamesNow = SketchContentUtil.codeNamesOf(transaction.board.sketches);
  const namesInUse = new Set(codeNamesNow.values());
  const namesGivenUp = new Map([...transaction.codeNamesAt(basedOn)].filter(([, codeName]) => !namesInUse.has(codeName)));

  return SketchContentUtil.sourceWithCodeNames(source, sketch.id, namesGivenUp, codeNamesNow);
}

/** Where the two sides clash, the merge depends on which one wins; where they only insert at one spot, just the order does. */
function holdsTheSameLines(first: string, second: string): boolean {
  return first.split('\n').sort().join('\n') === second.split('\n').sort().join('\n');
}

/** Requests are JSON from outside, so a field typed as text can hold anything. */
function anyText(value: string, field: string): string {
  if (String(value) !== value) throw new SketchRefusedError({ reason: 'textMissing', field });

  return value;
}

function sourceText(value: string): string {
  return withLineFeeds(anyText(value, 'source'));
}

function filledText(value: string, field: string): string {
  const text = anyText(value, field).trim();

  if (text === '') throw new SketchRefusedError({ reason: 'textEmpty', field });

  return text;
}
