import { afterEach, beforeEach, describe, expect, setSystemTime, test } from 'bun:test';
import { join } from 'node:path';
import { serveBoard } from '../server/BoardServer.ts';
import { ScratchBoard } from '../server/testing/ScratchBoard.ts';
import { BoardWatcher } from './BoardWatcher.ts';

/**
 * Each line wakes Claude, so a request that is told twice, never, or from before the watcher started does harm. The board
 * can come, go and be replaced by something else on the port while the watcher runs.
 */

const SHORT_TIMEOUT_MILLISECONDS = 50;

let scratch: ScratchBoard;
let server: Bun.Server<undefined> | null;
let port: number;

const ask = (question: string) => scratch.owner({ type: 'requestResearch', question });

function start(board = scratch): void {
  server = serveBoard({ store: board.store, preferencesPath: join(scratch.folder, 'preferences.json'), port, isDevelopment: false });
}

function startOther(answer: () => Response | Promise<Response>): void {
  server = Bun.serve({ port, hostname: '127.0.0.1', fetch: answer });
}

async function stop(): Promise<void> {
  await server?.stop(true);
  server = null;
}

beforeEach(async () => {
  scratch = new ScratchBoard();
  port = 0;
  start();
  port = server?.port ?? 0;
  ask('Old');
});

afterEach(async () => {
  await stop();
  scratch.remove();
});

test('tells each new request one time, and no edits', async () => {
  const watcher = new BoardWatcher(port);
  expect(await watcher.poll()).toEqual([]);
  ask('First');
  scratch.owner({ type: 'addIdea', label: 'Baseline' });
  ask('Second');
  const lines = await watcher.poll();

  expect(lines).toHaveLength(2);
  expect(lines[0]).toContain('First');
  expect(lines[1]).toContain('Second');
  expect(await watcher.poll()).toEqual([]);
});

test('tells a request with line breaks on one line', async () => {
  const watcher = new BoardWatcher(port);
  await watcher.poll();
  scratch.claude({ type: 'proposeDecisions', decisions: [{ title: 'Storage' }] });
  scratch.owner({ type: 'answerDecision', decision: 'D1', text: 'One\ntwo\r\n\n three\u2028four' });

  expect(await watcher.poll()).toEqual(['The owner answered D1: "One two three four" (revision 3).']);
});

describe('when the server starts after it', () => {
  beforeEach(stop);

  test('tells what was asked since the server started, and nothing older', async () => {
    const watcher = new BoardWatcher(port);
    expect(await watcher.poll()).toEqual([]);
    scratch.reopen();
    start();
    ask('New');
    const lines = await watcher.poll();

    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('New');
    expect(await watcher.poll()).toEqual([]);
  });

  test('does the same when something else answered on the port first', async () => {
    const watcher = new BoardWatcher(port);
    startOther(() => new Response('<html>'));
    expect(await watcher.poll()).toEqual([]);
    await stop();
    scratch.reopen();
    start();

    expect(await watcher.poll()).toEqual([]);
    ask('New');
    expect(await watcher.poll()).toHaveLength(1);
  });
});

test('goes on after a restart, with what was asked just before it', async () => {
  const watcher = new BoardWatcher(port);
  await watcher.poll();
  ask('Before the stop');
  await stop();
  expect(await watcher.poll()).toEqual([]);
  scratch.reopen();
  start();
  ask('After the start');

  expect(await watcher.poll()).toHaveLength(2);
  expect(await watcher.poll()).toEqual([]);
});

test('goes on after any answer that is not from a board', async () => {
  const watcher = new BoardWatcher(port);
  await watcher.poll();
  ask('New');

  const otherAnswers = [
    () => new Response('<html>'),
    () => Response.json(null),
    () => Response.json([]),
    () => Response.json({ revision: 900 }),
    () => Response.json({ revision: 900, history: [null] }),
    () => Response.json({ error: 'Internal error' }, { status: 500 }),
    () => Response.json({ revision: 900, history: [] }, { status: 500 }),
  ];

  for (const answer of otherAnswers) {
    await stop();
    startOther(answer);
    expect(await watcher.poll()).toEqual([]);
  }

  await stop();
  start();
  expect(await watcher.poll()).toHaveLength(1);
});

test('tells nothing old of a board that ran before it, when only the second poll reaches it', async () => {
  setSystemTime(Date.now() + 1000);
  const watcher = new BoardWatcher(port);
  setSystemTime();
  await stop();
  startOther(() => Response.json({ error: 'Internal error' }, { status: 500 }));
  expect(await watcher.poll()).toEqual([]);
  await stop();
  start();

  expect(await watcher.poll()).toEqual([]);
  ask('New');
  expect(await watcher.poll()).toHaveLength(1);
});

test('does not wait for ever for an answer', async () => {
  await stop();
  startOther(() => new Promise<Response>(() => {}));

  expect(await new BoardWatcher(port, SHORT_TIMEOUT_MILLISECONDS).poll()).toEqual([]);
});

test('tells no old requests of another board that takes over the port, whatever its revision', async () => {
  for (const extraRequests of [0, 5]) {
    const watcher = new BoardWatcher(port);
    ask('Seen by none');
    await watcher.poll();
    const other = new ScratchBoard();
    other.owner({ type: 'requestResearch', question: 'Old on the other' });

    for (let i = 0; i < extraRequests * scratch.board.revision; i++) other.owner({ type: 'requestResearch', question: `Older ${i}` });
    other.reopen();
    await stop();
    start(other);
    expect(await watcher.poll()).toEqual([]);
    other.owner({ type: 'requestResearch', question: 'New on the other' });
    expect(await watcher.poll()).toHaveLength(1);
    await stop();
    other.remove();
    start();
  }
});

test('starts from now on with a server that does not say when it opened its board', async () => {
  const history = [{ revision: 7, actor: 'owner', summary: 'asked something', kind: 'request' }];
  const watcher = new BoardWatcher(port);
  await stop();
  await watcher.poll();
  let revision = 7;
  startOther(() => Response.json({ revision, history: revision === 7 ? [] : history }));
  expect(await watcher.poll()).toEqual([]);
  revision = 8;

  expect(await watcher.poll()).toEqual(['The owner asked something (revision 7).']);
});
