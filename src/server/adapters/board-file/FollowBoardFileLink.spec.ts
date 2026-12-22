import { afterEach, beforeEach, expect, test } from 'bun:test';
import { symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { ScratchBoard } from '../../testing/ScratchBoard.ts';
import { followBoardFileLink } from './FollowBoardFileLink.ts';

let scratch: ScratchBoard;

beforeEach(() => {
  scratch = new ScratchBoard();
});

afterEach(() => scratch.remove());

test('gives the file behind a link', () => {
  const link = join(scratch.folder, 'link.json');
  symlinkSync(scratch.file, link);

  expect(followBoardFileLink(link)).toBe(scratch.file);
});

test('leaves a file, a missing file and a path below a file as they are', () => {
  for (const path of [scratch.file, join(scratch.folder, 'new.json'), join(scratch.file, 'board.json')]) expect(followBoardFileLink(path)).toBe(path);
});
