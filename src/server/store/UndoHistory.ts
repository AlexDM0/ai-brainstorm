import type { Sketch } from '../../shared/board.ts';
import type { DecidingUndoStep } from '../decide/DecidingUndo.ts';
import { type SketchUndoStep, extendUndoStep } from '../model/SketchUndo.ts';
import type { EntityKey } from '../transaction/@types/EntityTypes.ts';
import type { ImagesByEntity } from './@types/UndoTypes.ts';

const UNDO_STEPS_KEPT = 100;

export interface UndoStep {
  /** The one the action was answered with, by which a message on the page names it. */
  revision:     number;
  summary:      string;
  images:       ImagesByEntity;
  /** Claude changes a sketch while User works in it, so a sketch is undone line by line and not from its images. */
  sketches:     SketchUndoStep;
  deciding:     DecidingUndoStep | null;
  /** What Claude removed after the action, and what User removed and no undo brought back. */
  removedSince: Set<EntityKey>;
}

/** User's last changes, the newest last. Kept in memory only. */
export class UndoHistory {
  private readonly steps: UndoStep[] = [];

  isEmpty(): boolean {
    return this.steps.length === 0;
  }

  add(step: Omit<UndoStep, 'removedSince'>): void {
    this.steps.push({ ...step, removedSince: new Set() });

    if (this.steps.length > UNDO_STEPS_KEPT) this.steps.shift();
  }

  /** Lets typing that goes on in a sketch stay one step. */
  extendLast(sketch: Sketch, revision: number): void {
    const step = this.steps.at(-1);

    if (!step) return;
    extendUndoStep(step.sketches, sketch);
    step.revision = revision;
  }

  /** For what Claude removes, and for what the undo of a removal could not bring back: the rest is back by the time that an earlier step is the last one. */
  rememberRemoved(keys: EntityKey[]): void {
    for (const step of this.steps) for (const key of keys) step.removedSince.add(key);
  }

  has(revision: number): boolean {
    return this.steps.some((step) => step.revision === revision);
  }

  last(): UndoStep | undefined {
    return this.steps.at(-1);
  }

  removeLast(): void {
    this.steps.pop();
  }
}
