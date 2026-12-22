import { mergeSources } from '../../lib/source-lines/SourceLinesInterface.ts';
import type { Action, ActionResult, Sketch } from '../../shared/board.ts';
import { sourceOnPage } from '../../shared/MergeTypedSource.ts';
import { ActionRefusedError } from '../api.ts';

const MERGE_ATTEMPTS = 5;

/** The part of the board the drafts follow. `revision` is that of the whole board, a sketch has the one it last changed at. */
export interface SketchBoard {
  revision: number;
  sketches: Sketch[];
}

export interface SketchServer {
  send(actions: Action[]): Promise<ActionResult>;
  readBoard(): Promise<SketchBoard>;
}

export interface SketchDraftsOptions {
  server: SketchServer;
  /** Runs `flush` once typing pauses and returns how to call that off. */
  whenTypingPauses(flush: () => void): () => void;
  /** The text of a sketch changed by something other than typing here. */
  onMerged(sketchId: string, text: string): void;
  onFailure(cause: unknown): void;
}

type SketchEdit = Extract<Action, { type: 'editSketch' }> & { editId: string };

interface ArrivedSketch {
  sketch:        Sketch;
  boardRevision: number;
}

interface Draft {
  sketchId:         string;
  /** The source the server had at `basedOn`; the text here grew from it. */
  base:             string;
  basedOn:          number;
  text:             string;
  /** The board revision of the last answer; what an older board tells is outdated. */
  answeredRevision: number;
  /** Edits sent on `basedOn` and not refused, and closing edits that may land yet; the board tells by their id which of them landed. */
  sentEdits:        SketchEdit[];
  /** The newest sketch from the server, kept aside while a request is under way or a word is being composed. */
  arrived:          ArrivedSketch | null;
  sending:          boolean;
  composing:        boolean;
  callOffSend:      (() => void) | null;
  lastRequest:      Promise<unknown>;
}

/**
 * The text of every sketch as this page has it, typed but unsent words included. It sends them once typing pauses, and
 * merges what others changed in the meantime instead of overwriting either side.
 */
export class SketchDrafts {
  private readonly drafts = new Map<string, Draft>();

  constructor(private readonly options: SketchDraftsOptions) {}

  textOf(sketch: Sketch): string {
    return this.drafts.get(sketch.id)?.text ?? sketch.source;
  }

  receive({ revision, sketches }: SketchBoard): void {
    const present = new Set(sketches.map((sketch) => sketch.id));

    for (const [sketchId, draft] of this.drafts) {
      if (present.has(sketchId)) continue;
      this.callOff(draft);
      this.drafts.delete(sketchId);
    }

    for (const sketch of sketches) {
      const draft = this.drafts.get(sketch.id);

      if (draft) {
        draft.arrived = { sketch, boardRevision: revision };
        this.settle(draft);
        this.sendIfUnsent(draft);
        continue;
      }

      this.drafts.set(sketch.id, {
        sketchId:         sketch.id,
        base:             sketch.source,
        basedOn:          sketch.revision,
        text:             sketch.source,
        answeredRevision: 0,
        sentEdits:        [],
        arrived:          null,
        sending:          false,
        composing:        false,
        callOffSend:      null,
        lastRequest:      Promise.resolve(),
      });
    }
  }

  write(sketchId: string, text: string): void {
    const draft = this.drafts.get(sketchId);

    if (!draft) return;
    draft.text = text;
    this.callOff(draft);
    this.sendIfUnsent(draft);
  }

  /** While a word is being composed, by an input method or a dictation tool, its text may not change underneath. */
  setComposing(sketchId: string, composing: boolean): void {
    const draft = this.drafts.get(sketchId);

    if (!draft) return;
    draft.composing = composing;
    this.callOff(draft);
    this.settle(draft);
    this.sendIfUnsent(draft);
  }

  /** Sends the unsent text of a sketch, and in the same request the actions that must see it; null when nothing had to go. */
  flush(sketchId: string, following: Action[] = []): Promise<ActionResult | null> {
    const draft = this.drafts.get(sketchId);

    if (!draft) return Promise.resolve(null);
    const request = draft.lastRequest.then(() => this.deliver(draft, following));
    draft.lastRequest = request.catch(() => {});

    return request;
  }

  async flushAll(): Promise<void> {
    await Promise.all([...this.drafts.keys()].map((sketchId) => this.flush(sketchId)));
  }

  /**
   * The edits that may not be on the server yet, for the moment the page closes and no answer can be awaited. Each names
   * the edits it follows, so that the server can merge it with what landed. They count as sent from then on, because the
   * page can come back from the back/forward cache.
   */
  unsentEdits(): Action[] {
    return [...this.drafts.values()].flatMap((draft) => {
      const isOnServer = draft.text === draft.base && draft.sentEdits.every((edit) => edit.source === draft.text);

      if (isOnServer) return [];
      const closingEdit = { ...editOf(draft), follows: draft.sentEdits.map((edit) => edit.editId) };
      draft.sentEdits.push(closingEdit);

      return [closingEdit];
    });
  }

  private async deliver(draft: Draft, following: Action[]): Promise<ActionResult | null> {
    for (let attempt = 1; ; attempt += 1) {
      this.callOff(draft);
      const edit = draft.text === draft.base ? null : replacingEditOf(draft);

      if (!edit && following.length === 0) return null;
      draft.sending = true;

      if (edit) draft.sentEdits.push(edit);

      try {
        const answer = await this.options.server.send([...(edit ? [edit] : []), ...following]);
        draft.answeredRevision = Math.max(draft.answeredRevision, answer.revision);

        const mayLandYet = closingEditsAfter(edit, draft.sentEdits);

        if (edit) {
          draft.base = edit.source;
          draft.sentEdits = [edit, ...mayLandYet];
        }

        // An action after the edit may have changed the source again; then only the sketch itself tells which text goes with the revision.
        if (following.length === 0) {
          draft.basedOn = Math.max(draft.basedOn, answer.revision);
          draft.sentEdits = mayLandYet;
        }

        this.endRequest(draft);
        this.sendIfUnsent(draft);

        return answer;
      } catch (error) {
        const isRefused = error instanceof ActionRefusedError;

        if (isRefused) draft.sentEdits = draft.sentEdits.filter((sent) => sent !== edit);
        const newer = edit && isRefused ? await this.newerSketch(draft).catch(() => null) : null;

        if (newer && newer.boardRevision >= (draft.arrived?.boardRevision ?? 0)) draft.arrived = newer;
        const waitsForWord = draft.composing && following.length === 0;
        this.endRequest(draft);

        if (newer && waitsForWord) return null;

        if (!newer || attempt >= MERGE_ATTEMPTS) throw error;
      }
    }
  }

  private async newerSketch(draft: Draft): Promise<ArrivedSketch | null> {
    const { revision, sketches } = await this.options.server.readBoard();
    const sketch = sketches.find((candidate) => candidate.id === draft.sketchId && candidate.revision > draft.basedOn);

    return sketch ? { sketch, boardRevision: revision } : null;
  }

  private endRequest(draft: Draft): void {
    draft.sending = false;
    this.settle(draft);
  }

  private settle(draft: Draft): void {
    if (!draft.arrived || draft.sending || draft.composing) return;
    const { sketch, boardRevision } = draft.arrived;
    draft.arrived = null;

    if (boardRevision >= draft.answeredRevision) this.absorb(draft, sketch);
  }

  private absorb(draft: Draft, sketch: Sketch): void {
    if (sketch.revision < draft.basedOn) return;

    if (sketch.revision > draft.basedOn) {
      const landed = draft.sentEdits.filter((edit) => sketch.acceptedEditIds.includes(edit.editId)).at(-1);
      const base = landed?.source ?? draft.base;
      draft.base = base;
      // The server merges an edit that lands later in the same way, so that is what the text will have grown from.
      draft.sentEdits = closingEditsAfter(landed, draft.sentEdits).map((edit) => ({ ...edit, source: sourceOnPage(base, sketch.source, edit.source) }));
    }

    const hasUnsentText = draft.text !== draft.base;
    const text = hasUnsentText ? mergeSources(draft.base, draft.text, sketch.source) : sketch.source;
    draft.base = sketch.source;
    draft.basedOn = sketch.revision;

    if (text === draft.text) return;
    draft.text = text;
    this.options.onMerged(draft.sketchId, text);
  }

  private callOff(draft: Draft): void {
    draft.callOffSend?.();
    draft.callOffSend = null;
  }

  private sendIfUnsent(draft: Draft): void {
    if (draft.text === draft.base || draft.composing || draft.callOffSend) return;
    draft.callOffSend = this.options.whenTypingPauses(() => {
      draft.callOffSend = null;
      this.flush(draft.sketchId).catch((error: Error) => this.options.onFailure(error));
    });
  }
}

/** Only an edit that names what it follows can still land when the sketch has a newer revision; the server refuses any other. */
function closingEditsAfter(settled: SketchEdit | null | undefined, sentEdits: SketchEdit[]): SketchEdit[] {
  const later = settled ? sentEdits.slice(sentEdits.indexOf(settled) + 1) : sentEdits;

  return later.filter((edit) => edit.follows !== undefined);
}

/** The text here holds what every edit sent before changed, so the server may not take one of those in after this one. */
function replacingEditOf(draft: Draft): SketchEdit {
  const earlierEditIds = draft.sentEdits.map((edit) => edit.editId);

  return earlierEditIds.length === 0 ? editOf(draft) : { ...editOf(draft), replaces: earlierEditIds };
}

function editOf(draft: Draft): SketchEdit {
  return { type: 'editSketch', sketch: draft.sketchId, source: draft.text, basedOn: draft.basedOn, editId: crypto.randomUUID() };
}
