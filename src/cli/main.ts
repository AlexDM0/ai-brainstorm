#!/usr/bin/env bun
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { DEFAULT_PORT, notAPortSentence, portNumberIn } from '../shared/PortNumber.ts';
import { CommandLineError, readCommandArguments } from './CommandArguments.ts';

const repositoryFolder = resolve(realpathSync(import.meta.dir), '../..');

const usage = `brainstorm: the brainstorm board

Usage:
  brainstorm serve [board.json] [--port <port>] [--topic "<question>"]
      Serve the board for one brainstorm. The board file defaults to ./board.json and is
      created when missing, with its folder; the topic only applies to a new board. Port
      defaults to ${DEFAULT_PORT}.
  brainstorm watch [port]
      Print a line each time User presses a request button on the board (for Claude's Monitor).
  brainstorm help
      Show this help.

Board code: ${repositoryFolder}
Full HTTP API: ${repositoryFolder}/docs/reference.md`;

function portIn(text: string | undefined): number {
  if (text === undefined) return DEFAULT_PORT;
  const port = portNumberIn(text);

  if (port === null) throw new CommandLineError(notAPortSentence(text));

  return port;
}

/** Runs in this process, not in a child: a child would go on, and keep the board file, when this process is killed. */
async function serve(commandArguments: string[]): Promise<number> {
  const { positional, options } = readCommandArguments(commandArguments, { positionalLimit: 1, optionNames: ['port', 'topic'] });
  const port = portIn(options.get('port'));
  const boardFilePath = resolve(positional[0] ?? 'board.json');
  const [{ runServer }, { ServerEnvironment }] = await Promise.all([import('../server/RunServer.ts'), import('../server/ServerEnvironment.ts')]);
  process.chdir(repositoryFolder);

  return runServer({ boardFilePath, topic: options.get('topic') ?? ServerEnvironment.topic, port });
}

async function watch(commandArguments: string[]): Promise<number> {
  const { positional } = readCommandArguments(commandArguments, { positionalLimit: 1, optionNames: [] });
  const port = portIn(positional[0]);
  const { watchBoard } = await import('./BoardWatcher.ts');

  return watchBoard(port);
}

async function main(commandArguments: string[]): Promise<number> {
  const [command, ...rest] = commandArguments;

  switch (command) {
    case 'serve':
      return serve(rest);
    case 'watch':
      return watch(rest);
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

async function exitCodeOf(commandArguments: string[]): Promise<number> {
  try {
    return await main(commandArguments);
  } catch (error) {
    if (!(error instanceof CommandLineError)) throw error;
    console.error(error.message);

    return 1;
  }
}

process.exit(await exitCodeOf(Bun.argv.slice(2)));
