import type { LineEdit } from './@types/LineEditTypes.ts';
import { type AlignedSection, alignedSections } from './AlignedSections.ts';
import { linesWithEdits } from './LinesWithEdits.ts';
import { type ModelBlock, modelBlocks, withSurroundings } from './ModelBlocks.ts';

/** A model of the base that one side took from its place and put in again elsewhere: `block` tells where in the lines of `insertion`. */
interface MovedModel {
  insertion: LineEdit;
  block:     ModelBlock;
}

type EditsOfSection = (section: AlignedSection) => LineEdit[];

/** What one side of a merge made of the base: its edits, and what became of each model. */
export class SideOfMerge {
  private readonly pairedSections: Map<number, AlignedSection>;
  private readonly otherLines:     readonly string[];
  private currentEdits:            LineEdit[];

  constructor(private readonly baseLines: readonly string[], otherLines: readonly string[], editsOf: EditsOfSection) {
    const sections = alignedSections(baseLines, otherLines);

    this.otherLines = otherLines;
    this.pairedSections = new Map(sections.flatMap((section) => (section.isModel ? [[section.beforeStart, section]] : [])));
    this.currentEdits = sections.flatMap(editsOf);
  }

  get edits(): readonly LineEdit[] {
    return this.currentEdits;
  }

  hasInPlace(model: ModelBlock): boolean {
    return this.pairedSections.has(model.start) || !this.deletionOf(model);
  }

  /** The lines of the model on this side, wherever it is now; null when it is deleted. */
  linesOf(model: ModelBlock): readonly string[] | null {
    const section = this.pairedSections.get(model.start);

    if (section) return this.otherLines.slice(section.afterStart, section.afterEnd);
    const moved = this.movedModel(model);

    if (moved) return moved.insertion.lines.slice(moved.block.start, moved.block.end);

    return this.deletionOf(model) ? null : linesWithEdits(this.baseLines, this.editsIn(model), model);
  }

  /** Cuts each deletion at the models in it, so that one of them can stay without the others. */
  cutDeletions(models: ModelBlock[]): void {
    this.currentEdits = this.currentEdits.flatMap((edit) => {
      if (!isDeletionOutsideModels(edit)) return [edit];
      const cuts = models.filter((model) => isWithin(model, edit)).flatMap(({ start, end }) => [start, end]);
      const bounds = [...new Set([edit.start, ...cuts, edit.end])];

      return bounds.slice(1).map((end, index) => ({ ...edit, start: bounds[index] ?? edit.start, end }));
    });
  }

  /** Leaves a deleted model where it was, with the comment above it and the blank lines that set it apart. */
  keepInPlace(model: ModelBlock, models: ModelBlock[]): void {
    const deletion = this.deletionOf(model);

    if (!deletion) return;
    const kept = withSurroundings(this.baseLines, model, deletion, models);
    const isBlankInsertion = ({ start, end, lines }: LineEdit) => start === end && start >= deletion.start && start <= kept.start && lines.every((line) => !line.trim());

    this.currentEdits = this.currentEdits.flatMap((edit) => {
      if (isBlankInsertion(edit)) return [];

      if (edit !== deletion) return [edit];

      return [{ ...edit, end: kept.start }, { ...edit, start: kept.end }].filter(({ start, end }) => start < end);
    });
  }

  editsIn(model: ModelBlock): LineEdit[] {
    return this.currentEdits.filter((edit) => isEditIn(model, edit));
  }

  dropEditsIn(model: ModelBlock): void {
    this.currentEdits = this.currentEdits.filter((edit) => !isEditIn(model, edit));
  }

  /** Gives a moved model other lines at its new place; without lines it is gone there too. */
  replaceMoved(model: ModelBlock, lines: readonly string[] | null): void {
    const moved = this.movedModel(model);

    if (!moved) return;
    const { insertion, block } = moved;
    const above = insertion.lines.slice(0, block.start);
    const below = insertion.lines.slice(block.end);

    if (lines === null) {
      if (above.length > 0 && !above.at(-1)?.trim()) above.pop();
      else if (below.length > 0 && !below[0]?.trim()) below.shift();
    }

    const changed = { ...insertion, lines: [...above, ...lines ?? [], ...below] };
    this.currentEdits = this.currentEdits.flatMap((edit) => (edit !== insertion ? [edit] : changed.lines.length > 0 ? [changed] : []));
  }

  private deletionOf(model: ModelBlock): LineEdit | undefined {
    return this.currentEdits.find((edit) => isDeletionOutsideModels(edit) && isWithin(model, edit));
  }

  private movedModel(model: ModelBlock): MovedModel | null {
    if (this.hasInPlace(model)) return null;

    for (const insertion of this.currentEdits) {
      if (insertion.start !== insertion.end || insertion.modelStart !== null) continue;
      const block = modelBlocks(insertion.lines).find(({ name, isClosed }) => isClosed && name === model.name);

      if (block) return { insertion, block };
    }

    return null;
  }
}

function isDeletionOutsideModels({ start, end, lines, modelStart }: LineEdit): boolean {
  return modelStart === null && end > start && lines.length === 0;
}

/** In a source that is typed halfway, the edits do not know their model, so there the place tells. The deletion of the whole model is not in it. */
function isEditIn(model: ModelBlock, edit: LineEdit): boolean {
  const { start, end, modelStart } = edit;

  if (modelStart !== null) return modelStart === model.start;

  if (isDeletionOutsideModels(edit) && isWithin(model, edit)) return false;

  return start === end ? start > model.start && start < model.end : start >= model.start && end <= model.end;
}

function isWithin(model: ModelBlock, edit: LineEdit): boolean {
  return edit.start <= model.start && model.end <= edit.end;
}
