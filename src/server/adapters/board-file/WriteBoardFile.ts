import type { Board } from '../../../shared/board.ts';
import { writeFileAtomically } from '../WriteFileAtomically.ts';
import { BoardFileError } from './BoardFileError.ts';

export function writeBoardFile(filePath: string, board: Board): void {
  try {
    writeFileAtomically(filePath, `${JSON.stringify(board, null, 2)}\n`);
  } catch (error) {
    throw new BoardFileError(filePath, { reason: 'unwritable', detail: error instanceof Error ? error.message : String(error) });
  }
}
