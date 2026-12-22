import { resolve } from 'node:path';
import { DEFAULT_PORT, notAPortSentence, portNumberIn } from '../shared/PortNumber.ts';
import { runServer } from './RunServer.ts';
import { ServerEnvironment } from './ServerEnvironment.ts';

async function main(): Promise<number> {
  const portText = ServerEnvironment.port ?? String(DEFAULT_PORT);
  const port = portNumberIn(portText);

  if (port === null) {
    console.error(notAPortSentence(portText));

    return 1;
  }

  return runServer({ boardFilePath: resolve(process.argv[2] ?? ServerEnvironment.boardFile ?? 'board.json'), topic: ServerEnvironment.topic, port });
}

process.exit(await main());
