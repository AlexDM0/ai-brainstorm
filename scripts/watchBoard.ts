// Polls the board and prints one line for each request the owner makes with a button, such as "Draft the decisions",
// so a watcher wakes Claude only when asked. Ordinary edits stay quiet. Usage: bun scripts/watchBoard.ts [port]
import type { ChangesSince } from '../src/shared/board.ts';

const port = Number(process.argv[2] ?? 4400);
const pollMilliseconds = 2000;
const changesUrl = (since: number) => `http://localhost:${port}/api/changes?since=${since}`;

async function readChanges(since: number): Promise<ChangesSince | null> {
  try {
    const response = await fetch(changesUrl(since));
    const changes: ChangesSince = await response.json();

    return changes;
  } catch {
    return null;
  }
}

let revision = (await readChanges(Number.MAX_SAFE_INTEGER))?.revision ?? 0;

for (;;) {
  await Bun.sleep(pollMilliseconds);
  const changes = await readChanges(revision);

  if (!changes) continue;

  for (const entry of changes.history) {
    if (entry.kind === 'request') console.log(`The owner ${entry.summary} (revision ${entry.revision}).`);
  }

  revision = changes.revision;
}
