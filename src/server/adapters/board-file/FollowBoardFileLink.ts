import { existsSync, lstatSync, realpathSync } from 'node:fs';

/** The file behind a symbolic link: a lock on the link would not guard that file, and a save would replace the link. */
export function followBoardFileLink(filePath: string): string {
  return existsSync(filePath) && lstatSync(filePath).isSymbolicLink() ? realpathSync(filePath) : filePath;
}
