import type { BoardFileRefusal } from './@types/BoardFileTypes.ts';
import { BoardFileWordingUtil } from './utils/BoardFileWordingUtil.ts';

/** A board file that is there but cannot be used. The server stops on it, so that it never writes over the file. */
export class BoardFileError extends Error {
  constructor(readonly filePath: string, readonly refusal: BoardFileRefusal) {
    super(BoardFileWordingUtil.refusalSentence(filePath, refusal));
  }
}
