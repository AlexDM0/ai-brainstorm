import type { SketchRefusal } from './@types/SketchActionTypes.ts';

/** A sketch action that a rule refuses; the store words the refusal. */
export class SketchRefusedError extends Error {
  constructor(readonly refusal: SketchRefusal) {
    super(refusal.reason);
  }
}
