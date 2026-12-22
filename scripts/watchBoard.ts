// Prints one line for each request the owner makes with a button, such as "Draft the decisions", so a watcher wakes Claude
// only when asked. Ordinary edits stay quiet. Usage: bun scripts/watchBoard.ts [port]
import { watchBoard } from '../src/cli/BoardWatcher.ts';
import { DEFAULT_PORT, notAPortSentence, portNumberIn } from '../src/shared/PortNumber.ts';

const portText = process.argv[2] ?? String(DEFAULT_PORT);
const port = portNumberIn(portText);

if (port === null) {
  console.error(notAPortSentence(portText));
  process.exit(1);
}

await watchBoard(port);
