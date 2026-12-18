#!/usr/bin/env bun
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';

const repositoryFolder = resolve(realpathSync(import.meta.dir), '../..');
const serverEntry = resolve(repositoryFolder, 'src/server/main.ts');
const watcherEntry = resolve(repositoryFolder, 'scripts/watchBoard.ts');
const defaultPort = '4400';

const usage = `brainstorm: the brainstorm board

Usage:
  brainstorm serve [board.json] [--port <port>] [--topic "<question>"]
      Serve the board for one brainstorm. The board file defaults to ./board.json and is
      created when missing; the topic only applies to a new board. Port defaults to ${defaultPort}.
  brainstorm watch [port]
      Print a line each time User presses a request button on the board (for Claude's Monitor).
  brainstorm help
      Show this help.

Board code: ${repositoryFolder}
Full HTTP API: ${repositoryFolder}/docs/reference.md`;

interface ParsedArguments {
  positional: string[];
  options:    Map<string, string>;
}

function parseArguments(commandArguments: string[]): ParsedArguments {
  const positional: string[] = [];
  const options = new Map<string, string>();

  for (let i = 0; i < commandArguments.length; i++) {
    const argument = commandArguments[i] ?? '';

    if (!argument.startsWith('--')) {
      positional.push(argument);
      continue;
    }

    const value = commandArguments[i + 1];

    if (value === undefined) throw new Error(`${argument} needs a value`);
    options.set(argument.slice(2), value);
    i++;
  }

  return { positional, options };
}

async function runChild(command: string[], environment: Record<string, string>): Promise<number> {
  const child = Bun.spawn(command, {
    cwd:   repositoryFolder,
    env:   { ...process.env, ...environment },
    stdio: ['inherit', 'inherit', 'inherit'],
  });

  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => child.kill(signal));

  return child.exited;
}

async function serve(parsed: ParsedArguments): Promise<number> {
  const boardFile = resolve(parsed.positional[0] ?? 'board.json');
  const topic = parsed.options.get('topic');
  const port = parsed.options.get('port') ?? defaultPort;

  return runChild([process.execPath, serverEntry, boardFile], topic === undefined ? { PORT: port } : { PORT: port, TOPIC: topic });
}

async function watch(parsed: ParsedArguments): Promise<number> {
  return runChild([process.execPath, watcherEntry, parsed.positional[0] ?? defaultPort], {});
}

async function main(commandArguments: string[]): Promise<number> {
  const [command, ...rest] = commandArguments;

  switch (command) {
    case 'serve':
      return serve(parseArguments(rest));
    case 'watch':
      return watch(parseArguments(rest));
    case undefined:
    case 'help':
    case '--help':
    case '-h':
      console.log(usage);

      return 0;
    default:
      console.error(`Unknown command: ${command}\n\n${usage}`);

      return 1;
  }
}

process.exit(await main(Bun.argv.slice(2)));
