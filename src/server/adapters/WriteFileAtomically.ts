import { closeSync, fsyncSync, openSync, renameSync, writeFileSync } from 'node:fs';

/** Replaces a file in one step, so a reader or a crash never meets half of it. */
export function writeFileAtomically(filePath: string, text: string): void {
  const temporaryPath = `${filePath}.tmp`;
  const file = openSync(temporaryPath, 'w');

  try {
    writeFileSync(file, text);
    fsyncSync(file);
  } finally {
    closeSync(file);
  }

  renameSync(temporaryPath, filePath);
}
