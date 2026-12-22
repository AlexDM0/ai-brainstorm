import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { chmodSync, existsSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ScratchBoard } from '../server/testing/ScratchBoard.ts';

/** The real command on free ports: what it says when it cannot start, and who may serve a board file after a stop or a kill. */

const COMMAND = resolve(import.meta.dir, 'main.ts');

let scratch: ScratchBoard;
let running: Bun.Subprocess<'ignore', 'pipe', 'pipe'>[];

beforeEach(() => {
  scratch = new ScratchBoard();
  running = [];
});

afterEach(async () => {
  for (const child of running) child.kill('SIGKILL');
  await Promise.all(running.map((child) => child.exited));
  scratch.remove();
});

function run(...commandArguments: string[]) {
  const child = Bun.spawn([process.execPath, COMMAND, ...commandArguments], { cwd: scratch.folder, stdio: ['ignore', 'pipe', 'pipe'] });
  running.push(child);

  return child;
}

/** Starts a server and gives its process and address, once it says that it runs. */
async function serve(...commandArguments: string[]) {
  const child = run('serve', '--port', '0', ...commandArguments);
  let said = '';

  for await (const chunk of child.stdout.pipeThrough(new TextDecoderStream())) {
    said += chunk;
    const address = /http:\/\/localhost:\d+/.exec(said)?.[0];

    if (address) return { child, address };
  }

  throw new Error(`The server did not start: ${await new Response(child.stderr).text()}`);
}

/** Expects that the command stops with code 1 and one line, and gives that line. */
async function refusalOf(...commandArguments: string[]): Promise<string> {
  const child = run(...commandArguments);
  const [said, output, exitCode] = await Promise.all([new Response(child.stderr).text(), new Response(child.stdout).text(), child.exited]);

  expect({ exitCode, output, lines: said.trim().split('\n').length }).toEqual({ exitCode: 1, output: '', lines: 1 });

  return said.trim();
}

const boardFile = (name = 'new.json') => join(scratch.folder, name);

describe('a second server on the same board file', () => {
  test('is refused with the file and the process, and changes nothing', async () => {
    const { child, address } = await serve(boardFile());
    await fetch(`${address}/api/actions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"type":"addIdea","label":"Baseline"}' });
    const filesBefore = readdirSync(scratch.folder).map((name) => [name, readFileSync(boardFile(name), 'utf8')]);

    expect(await refusalOf('serve', boardFile(), '--port', '0')).toBe(`The board file ${boardFile()} is already served by process ${child.pid}; use that board, or stop it first.`);
    expect(readdirSync(scratch.folder).map((name) => [name, readFileSync(boardFile(name), 'utf8')])).toEqual(filesBefore);
    expect((await fetch(`${address}/api/board`)).status).toBe(200);
  });

  test('is refused by way of a symbolic link too, and a save through the link keeps the link', async () => {
    symlinkSync(scratch.file, boardFile('link.json'));
    const { child, address } = await serve(boardFile('link.json'));
    await fetch(`${address}/api/actions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"type":"addIdea","label":"Baseline"}' });

    expect(scratch.readFile()).toContain('Baseline');
    expect(await refusalOf('serve', scratch.file, '--port', '0')).toContain(`is already served by process ${child.pid};`);
  });

  for (const signal of ['SIGTERM', 'SIGINT', 'SIGKILL'] as const) {
    test(`starts after a ${signal} of the first`, async () => {
      const { child, address } = await serve(boardFile());
      child.kill(signal);
      await child.exited;

      expect(existsSync(`${boardFile()}.lock`)).toBe(signal === 'SIGKILL');
      await expect(fetch(address)).rejects.toThrow();
      await serve(boardFile());
    });
  }
});

describe('serve', () => {
  test('makes the missing folder of a new board', async () => {
    await serve('sessions/today/topic.json', '--topic=Example question');

    expect(JSON.parse(readFileSync(boardFile('sessions/today/topic.json'), 'utf8'))).toMatchObject({ topic: 'Example question' });
  });

  test('refuses a path that cannot be written', async () => {
    expect(await refusalOf('serve', join(scratch.file, 'topic.json'), '--port', '0')).toContain('cannot be written');
    chmodSync(scratch.folder, 0o555);

    try {
      expect(await refusalOf('serve', boardFile(), '--port', '0')).toContain('cannot be written');
    } finally {
      chmodSync(scratch.folder, 0o755);
    }
  });

  test('refuses a damaged board, and leaves no lock behind', async () => {
    writeFileSync(boardFile(), '{"revision": 3');
    expect(await refusalOf('serve', boardFile(), '--port', '0')).toContain('is not valid JSON');

    expect(existsSync(`${boardFile()}.lock`)).toBe(false);
  });

  test('refuses a port in use, and leaves no board file behind', async () => {
    const { address } = await serve(boardFile('first.json'));
    const { port } = new URL(address);
    expect(await refusalOf('serve', boardFile('second.json'), `--port=${port}`)).toBe(`Port ${port} cannot be opened: it is in use, or this user may not open it. Choose another one with --port.`);

    expect(readdirSync(scratch.folder).filter((name) => name.startsWith('second'))).toEqual([]);
  });
});

test('a mistake on the command line gets one sentence, and makes no file', async () => {
  expect(await refusalOf('serve', boardFile(), '--port', 'abc')).toBe('"abc" is not a port: give a whole number from 0 to 65535.');
  expect(await refusalOf('serve', boardFile(), '--port', '0', '--prot', '4500')).toBe('Unknown option --prot; "brainstorm help" shows the usage.');
  expect(await refusalOf('watch', 'abc')).toBe('"abc" is not a port: give a whole number from 0 to 65535.');

  expect(existsSync(boardFile())).toBe(false);
});
