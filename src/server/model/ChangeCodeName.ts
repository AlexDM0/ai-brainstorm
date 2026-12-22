import type { Sketch } from '../../shared/board.ts';
import type { SketchTransaction } from './@types/SketchActionTypes.ts';
import { SketchContentUtil } from './utils/SketchContentUtil.ts';

/** Gives a sketch a new code name and rewrites every other sketch that refers to it. */
export function changeCodeName(transaction: SketchTransaction, sketch: Sketch, codeName: string): void {
  const board = transaction.board;
  const codeNamesBefore = SketchContentUtil.codeNamesOf(board.sketches);
  sketch.codeName = codeName;
  const codeNamesAfter = SketchContentUtil.codeNamesOf(board.sketches);

  board.sketches = board.sketches.map((other) => {
    if (other === sketch) return other;
    const renamed = SketchContentUtil.withCodeNames(other, codeNamesBefore, codeNamesAfter);

    if (SketchContentUtil.isSameContent(renamed, other)) return other;
    transaction.touch('sketch', other.id);

    return renamed;
  });
}
