import type { Board } from '../../../shared/board.ts';
import { writeFileAtomically } from '../WriteFileAtomically.ts';

export function writeBoardFile(filePath: string, board: Board): void {
  writeFileAtomically(filePath, `${JSON.stringify(board, null, 2)}\n`);
}
