import { afterEach, beforeEach, expect, test } from 'bun:test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ScratchBoard } from '../../testing/ScratchBoard.ts';
import { BoardFileError } from './BoardFileError.ts';
import { lockBoardFile } from './LockBoardFile.ts';

/** One server per board file, and never a file that stays locked by a server that is gone. */

let scratch: ScratchBoard;
let filePath: string;

beforeEach(() => {
  scratch = new ScratchBoard();
  filePath = join(scratch.folder, 'locked.json');
});

afterEach(() => scratch.remove());

test('refuses a second lock and names the process that holds the first', () => {
  const lock = lockBoardFile(filePath);

  expect(() => lockBoardFile(filePath)).toThrow(new BoardFileError(filePath, { reason: 'inUse', processId: process.pid }));
  expect(readFileSync(`${filePath}.lock`, 'utf8')).toBe(`${process.pid}\n`);
  lock.release();
});

test('leaves nothing behind when it is released, and can be taken again', () => {
  lockBoardFile(filePath).release();
  expect(existsSync(`${filePath}.lock`)).toBe(false);
  lockBoardFile(filePath).release();
});

test('takes over a lock file that no process holds, also when its number belongs to a running process now', () => {
  for (const text of ['', 'damaged', '99999999\n', `${process.pid}\n`]) {
    writeFileSync(`${filePath}.lock`, text);
    lockBoardFile(filePath).release();
  }
});

test('makes the folder of a new board', () => {
  const nested = join(scratch.folder, 'sessions/today/board.json');
  lockBoardFile(nested).release();

  expect(existsSync(join(scratch.folder, 'sessions/today'))).toBe(true);
});

test('says that a path below a file cannot be written', () => {
  expect(() => lockBoardFile(join(scratch.file, 'board.json'))).toThrow('cannot be written');
});
