import { resolve } from 'node:path';
import { serveBoard } from './BoardServer.ts';
import { BoardFileError } from './adapters/board-file/BoardFileError.ts';
import { BoardStore } from './store/BoardStore.ts';

const boardFilePath = resolve(process.argv[2] ?? process.env.BOARD_FILE ?? 'board.json');

/** One file beside the board's code, shared by every session on every port, so a preference follows the owner. */
const preferencesPath = resolve(import.meta.dir, '../../user-preferences.json');

function openStore(): BoardStore {
  try {
    return new BoardStore(boardFilePath, process.env.TOPIC ?? 'Untitled brainstorm');
  } catch (error) {
    if (!(error instanceof BoardFileError)) throw error;
    console.error(error.message);
    process.exit(1);
  }
}

const server = serveBoard({
  store:         openStore(),
  preferencesPath,
  port:          Number(process.env.PORT ?? 4400),
  isDevelopment: process.env.NODE_ENV !== 'production',
});

console.log(`Board on http://localhost:${server.port} — state in ${boardFilePath}`);
