import type { Sketch } from '../../shared/board.ts';
import type { AcceptedEdit, CodeNames, SentEdit } from './@types/SketchActionTypes.ts';

const REMEMBERED_SOURCES_PER_SKETCH = 500;
const REMEMBERED_REPLACED_EDITS = 5000;

/** Without a source and a code name from the revision in which the sketch was removed. */
interface RememberedSketch {
  revision: number;
  source:   string | null;
  codeName: string | null;
}

/** The sources and code names a reader may still hold, so a proposal made on them can be merged. Kept in memory only. */
export class SketchSourceHistory {
  private readonly rememberedBySketch = new Map<string, RememberedSketch[]>();
  private readonly sentEdits = new Map<string, SentEdit>();
  private acceptedEdits = new Map<string, AcceptedEdit>();
  private replacedEditIds = new Set<string>();

  remember(sketches: Sketch[], boardRevision: number): void {
    for (const { id, revision, source, codeName } of sketches) this.add(id, { revision, source, codeName });

    for (const [id, remembered] of this.rememberedBySketch) {
      const isRemoved = sketches.every((sketch) => sketch.id !== id);

      if (isRemoved && remembered.at(-1)?.codeName !== null) this.add(id, { revision: boardRevision, source: null, codeName: null });
    }

    this.rememberAcceptedEdits(sketches);
  }

  /** Before it is known if the request of the edit lands: the next `remember` tells. */
  rememberEdit(editId: string, edit: SentEdit): void {
    this.sentEdits.set(editId, edit);
  }

  acceptedEdit(editId: string): AcceptedEdit | null {
    return this.acceptedEdits.get(editId) ?? null;
  }

  editIsReplaced(editId: string): boolean {
    return this.replacedEditIds.has(editId);
  }

  sourceAt(sketchId: string, revision: number): string | null {
    return this.sketchAt(sketchId, revision)?.source ?? null;
  }

  codeNamesAt(revision: number): CodeNames {
    return new Map([...this.rememberedBySketch.keys()].flatMap((id) => {
      const codeName = this.sketchAt(id, revision)?.codeName;

      return codeName ? [[id, codeName] as const] : [];
    }));
  }

  /**
   * The names that belonged to more than one sketch while this one stayed at the revision that was read. It may have been
   * read at any moment in that time, so for these names nobody can tell which sketch was meant.
   */
  sharedCodeNamesAt(sketchId: string, revision: number): ReadonlySet<string> {
    const nextRevision = this.nextRevisionAfter(sketchId, revision);
    const idByCodeName = new Map<string, string>();
    const shared = new Set<string>();

    for (const [id, remembered] of this.rememberedBySketch) {
      for (const [index, { revision: start, codeName }] of remembered.entries()) {
        const end = remembered[index + 1]?.revision ?? Infinity;

        if (codeName === null || start >= nextRevision || end <= revision) continue;

        if ((idByCodeName.get(codeName) ?? id) !== id) shared.add(codeName);
        idByCodeName.set(codeName, id);
      }
    }

    return shared;
  }

  private rememberAcceptedEdits(sketches: Sketch[]): void {
    this.acceptedEdits = new Map(sketches.flatMap(({ revision, acceptedEditIds }) => acceptedEditIds.flatMap((editId) => {
      const sentEdit = this.sentEdits.get(editId);
      const edit = sentEdit === undefined ? this.acceptedEdits.get(editId) : { ...sentEdit, revision };

      return edit ? [[editId, edit] as const] : [];
    })));
    const replacedNow = [...this.sentEdits].flatMap(([editId, { earlierEditIds }]) => (this.acceptedEdits.has(editId) ? earlierEditIds : []));

    if (replacedNow.length > 0) this.replacedEditIds = new Set([...this.replacedEditIds, ...replacedNow].slice(-REMEMBERED_REPLACED_EDITS));
    this.sentEdits.clear();
  }

  private add(id: string, sketch: RememberedSketch): void {
    const remembered = this.rememberedBySketch.get(id) ?? [];

    if (remembered.at(-1)?.revision === sketch.revision) return;
    this.rememberedBySketch.set(id, [...remembered, sketch].slice(-REMEMBERED_SOURCES_PER_SKETCH));
  }

  private nextRevisionAfter(sketchId: string, revision: number): number {
    return this.rememberedBySketch.get(sketchId)?.find((remembered) => remembered.revision > revision)?.revision ?? Infinity;
  }

  private sketchAt(sketchId: string, revision: number): RememberedSketch | undefined {
    return this.rememberedBySketch.get(sketchId)?.filter((remembered) => remembered.revision <= revision).at(-1);
  }
}
