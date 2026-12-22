import { afterEach, beforeEach, expect, test } from 'bun:test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ScratchBoard } from '../testing/ScratchBoard.ts';
import { writeFileAtomically } from './WriteFileAtomically.ts';

/** The file holds the old text or the new one, never half of it. */

let scratch: ScratchBoard;

beforeEach(() => {
  scratch = new ScratchBoard();
});

afterEach(() => scratch.remove());

test('replaces the file and leaves no temporary one', () => {
  const filePath = join(scratch.folder, 'notes.txt');
  writeFileSync(filePath, 'A longer old text');
  writeFileAtomically(filePath, 'New');

  expect(readFileSync(filePath, 'utf8')).toBe('New');
  expect(existsSync(`${filePath}.tmp`)).toBe(false);
});

test('leaves the file as it was when the new text cannot be written', () => {
  const filePath = join(scratch.folder, 'notes.txt');
  writeFileSync(filePath, 'Old');
  mkdirSync(`${filePath}.tmp`);

  expect(() => writeFileAtomically(filePath, 'New')).toThrow();
  expect(readFileSync(filePath, 'utf8')).toBe('Old');
});
