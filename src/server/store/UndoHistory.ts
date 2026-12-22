import type { Sketch } from '../../shared/board.ts';
import type { DecidingUndoStep } from '../decide/DecidingUndo.ts';
import { type SketchUndoStep, extendUndoStep } from '../model/SketchUndo.ts';
import type { BeforeImages } from '../transaction/@types/EntityTypes.ts';

const UNDO_STEPS_KEPT = 100;

export interface UndoStep {
  summary:      string;
  beforeImages: BeforeImages;
  /** Claude changes a sketch while User works in it, so a sketch is not restored whole from its before image. */
  sketches:     SketchUndoStep;
  deciding:     DecidingUndoStep | null;
}

/** User's last changes, the newest last. Kept in memory only. */
export class UndoHistory {
  private readonly steps: UndoStep[] = [];

  isEmpty(): boolean {
    return this.steps.length === 0;
  }

  add(step: UndoStep): void {
    this.steps.push(step);

    if (this.steps.length > UNDO_STEPS_KEPT) this.steps.shift();
  }

  /** Lets typing that goes on in a sketch stay one step. */
  extendLast(sketch: Sketch): void {
    const step = this.steps.at(-1);

    if (step) extendUndoStep(step.sketches, sketch);
  }

  last(): UndoStep | undefined {
    return this.steps.at(-1);
  }

  removeLast(): void {
    this.steps.pop();
  }
}
