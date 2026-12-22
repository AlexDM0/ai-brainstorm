import { constants } from 'node:os';
import { resolve } from 'node:path';
import { serveBoard } from './BoardServer.ts';
import { ServerEnvironment } from './ServerEnvironment.ts';
import { BoardFileError } from './adapters/board-file/BoardFileError.ts';
import { followBoardFileLink } from './adapters/board-file/FollowBoardFileLink.ts';
import { lockBoardFile } from './adapters/board-file/LockBoardFile.ts';
import { BoardStore } from './store/BoardStore.ts';

const STOP_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const;
const SIGNAL_EXIT_CODE_BASE = 128;

export interface ServerRunSettings {
  boardFilePath: string;
  /** For a new board only. */
  topic?:        string;
  port:          number;
}

interface RunningServer {
  port: number | undefined;
  stop(): Promise<void>;
}

/** Bun gives the same code for a port in use and for one that needs more rights, such as 80. */
class PortUnavailableError extends Error {
  constructor(port: number) {
    super(`Port ${port} cannot be opened: it is in use, or this user may not open it. Choose another one with --port.`);
  }
}

/** Serves one board until a signal stops it, and returns the exit code. */
export async function runServer(settings: ServerRunSettings): Promise<number> {
  const stopSignal = stopSignalExitCode();

  try {
    const boardFilePath = followBoardFileLink(settings.boardFilePath);
    const server = startServer({ ...settings, boardFilePath });
    console.log(`Board on http://localhost:${server.port} — state in ${boardFilePath}`);
    const exitCode = await stopSignal;
    await server.stop();

    return exitCode;
  } catch (error) {
    if (!(error instanceof BoardFileError || error instanceof PortUnavailableError)) throw error;
    console.error(error.message);

    return 1;
  }
}

/** A new board gets its file last, so a start that fails leaves none behind. */
function startServer({ boardFilePath, topic, port }: ServerRunSettings): RunningServer {
  const lock = lockBoardFile(boardFilePath);
  let server: Bun.Server<undefined> | undefined;

  try {
    const store = new BoardStore(boardFilePath, topic ?? 'Untitled brainstorm');
    server = serveOnPort(store, port);
    store.createMissingFile();
  } catch (error) {
    void server?.stop(true);
    lock.release();

    throw error;
  }

  const { port: servedPort } = server;

  return {
    port: servedPort,
    async stop() {
      await server.stop(true);
      lock.release();
    },
  };
}

function serveOnPort(store: BoardStore, port: number): Bun.Server<undefined> {
  // One file beside the board's code, shared by every session on every port, so a preference follows the owner.
  const preferencesPath = resolve(import.meta.dir, '../../user-preferences.json');

  try {
    return serveBoard({ store, preferencesPath, port, isDevelopment: ServerEnvironment.isDevelopment });
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'EADDRINUSE') throw new PortUnavailableError(port);

    throw error;
  }
}

function stopSignalExitCode(): Promise<number> {
  return new Promise((resolveExitCode) => {
    for (const signal of STOP_SIGNALS) process.once(signal, () => resolveExitCode(SIGNAL_EXIT_CODE_BASE + constants.signals[signal]));
  });
}
