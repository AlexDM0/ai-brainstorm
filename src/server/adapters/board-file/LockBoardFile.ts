import { dlopen } from 'bun:ffi';
import { closeSync, fstatSync, ftruncateSync, mkdirSync, openSync, readFileSync, rmSync, statSync, writeSync } from 'node:fs';
import { dirname } from 'node:path';
import { BoardFileError } from './BoardFileError.ts';

const C_LIBRARY = process.platform === 'darwin' ? 'libSystem.B.dylib' : 'libc.so.6';

/** LOCK_EX | LOCK_NB: for one process only, and answer at once. */
const EXCLUSIVE_WITHOUT_WAITING = 6;

export interface BoardFileLock {
  release(): void;
}

/**
 * Claims a board file for this process, in its folder, which is made when it is missing. The operating system holds the
 * lock and drops it when the process ends in any way, so a lock file that a killed server left behind blocks nothing.
 */
export function lockBoardFile(boardFilePath: string): BoardFileLock {
  const lockPath = `${boardFilePath}.lock`;

  try {
    mkdirSync(dirname(boardFilePath), { recursive: true });

    for (;;) {
      const file = openSync(lockPath, 'a+');

      if (!lockIsObtained(file)) {
        closeSync(file);
        throw new BoardFileError(boardFilePath, { reason: 'inUse', processId: processIdIn(lockPath) });
      }

      // A server that stopped in between removed the file that was opened here: then the lock is on no file at all.
      if (isStillAt(lockPath, file)) return heldLock(lockPath, file);
      closeSync(file);
    }
  } catch (error) {
    if (error instanceof BoardFileError || !(error instanceof Error)) throw error;

    throw new BoardFileError(boardFilePath, { reason: 'unwritable', detail: error.message });
  }
}

function heldLock(lockPath: string, file: number): BoardFileLock {
  ftruncateSync(file);
  writeSync(file, `${process.pid}\n`);

  return {
    release() {
      rmSync(lockPath, { force: true });
      closeSync(file);
    },
  };
}

function lockIsObtained(file: number): boolean {
  const library = dlopen(C_LIBRARY, { flock: { args: ['i32', 'i32'], returns: 'i32' } });

  try {
    return library.symbols.flock(file, EXCLUSIVE_WITHOUT_WAITING) === 0;
  } finally {
    library.close();
  }
}

function isStillAt(lockPath: string, file: number): boolean {
  return statSync(lockPath, { throwIfNoEntry: false })?.ino === fstatSync(file).ino;
}

/** Null in the moment before the other server wrote it. */
function processIdIn(lockPath: string): number | null {
  try {
    return Number.parseInt(readFileSync(lockPath, 'utf8'), 10) || null;
  } catch {
    return null;
  }
}
