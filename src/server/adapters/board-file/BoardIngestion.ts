import { readFileSync } from 'node:fs';
import type { Board } from '../../../shared/board.ts';
import type { StoredBoard } from './@types/BoardFileTypes.ts';
import { BoardFileError } from './BoardFileError.ts';
import { checkStoredBoard } from './CheckStoredBoard.ts';
import { BoardMigrationUtil } from './utils/BoardMigrationUtil.ts';

/** Reads a board file of this or an earlier version. It never writes: an older file gets today's format with the next change. */
export class BoardIngestion {
  constructor(private readonly filePath: string) {}

  /** The board in the file, or null when there is no file. */
  read(): Board | null {
    const text = this.readText();

    return text === null ? null : BoardMigrationUtil.currentBoard(this.storedBoardIn(text));
  }

  private readText(): string | null {
    try {
      return readFileSync(this.filePath, 'utf8');
    } catch (error) {
      if (!(error instanceof Error)) throw error;

      if ('code' in error && error.code === 'ENOENT') return null;

      throw new BoardFileError(this.filePath, { reason: 'unreadable', detail: error.message });
    }
  }

  private storedBoardIn(text: string): StoredBoard {
    const content = this.parse(text);
    const problem = checkStoredBoard(content, '');

    if (problem) throw new BoardFileError(this.filePath, problem.field === '' ? { reason: 'notABoard' } : { reason: 'fieldUnusable', ...problem });

    return content;
  }

  private parse(text: string) {
    try {
      return JSON.parse(text);
    } catch (error) {
      if (error instanceof SyntaxError) throw new BoardFileError(this.filePath, { reason: 'notJson', detail: error.message });

      throw error;
    }
  }
}
