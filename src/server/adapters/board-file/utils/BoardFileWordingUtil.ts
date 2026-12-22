import { problemWords } from '../../ProblemWords.ts';
import type { BoardFileRefusal } from '../@types/BoardFileTypes.ts';

const NOTHING_CHANGED = 'The file was not changed; repair it, or start with another file.';

function problemSentence(filePath: string, refusal: BoardFileRefusal): string {
  switch (refusal.reason) {
    case 'unreadable': return `The board file ${filePath} cannot be read (${refusal.detail}).`;

    case 'notJson': return `The board file ${filePath} is not valid JSON (${refusal.detail}).`;

    case 'notABoard': return `The board file ${filePath} does not hold a board.`;

    case 'fieldUnusable': return `The board file ${filePath} cannot be used: ${problemWords(refusal)}.`;
  }
}

function refusalSentence(filePath: string, refusal: BoardFileRefusal): string {
  return `${problemSentence(filePath, refusal)} ${NOTHING_CHANGED}`;
}

/** Words why a board file is refused, for the one who starts the server. */
export const BoardFileWordingUtil = { refusalSentence } as const;
