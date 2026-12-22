import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { serveBoard } from './BoardServer.ts';
import { ScratchBoard } from './testing/ScratchBoard.ts';

/**
 * Real requests to a server on a free port. A page from elsewhere can reach that port through the browser of the owner,
 * so each route must turn it away, and must still answer the board page and curl.
 */

let scratch: ScratchBoard;
let server: ReturnType<typeof serveBoard>;
let preferencesPath: string;

beforeEach(() => {
  scratch = new ScratchBoard();
  scratch.owner({ type: 'addIdea', label: 'Outcomes' });
  preferencesPath = join(scratch.folder, 'preferences.json');
  server = serveBoard({ store: scratch.store, preferencesPath, port: 0, isDevelopment: false });
});

afterEach(async () => {
  await server.stop(true);
  scratch.remove();
});

const JSON_HEADERS = { 'Content-Type': 'application/json' };

const ROUTES = [
  { path: '/api/board', method: 'GET' },
  { path: '/api/changes?since=0', method: 'GET' },
  { path: '/api/events', method: 'GET' },
  { path: '/api/preferences', method: 'GET' },
  { path: '/api/actions', method: 'POST', body: '{"actor":"owner","actions":[{"type":"addIdea","label":"Planted"}]}' },
  { path: '/api/undo', method: 'POST', body: '{}' },
  { path: '/api/preferences', method: 'POST', body: '{"theme":"dark"}' },
];

type Route = (typeof ROUTES)[number];

const addressOf = (name: string) => `http://${name}:${server.port}`;

/** The status alone; the event stream never ends, so its body is dropped. */
async function statusOf({ path, method, body }: Route, headers: Record<string, string>, name = '127.0.0.1'): Promise<number> {
  const response = await fetch(`${addressOf(name)}${path}`, { method, headers, body });
  await response.body?.cancel();

  return response.status;
}

/** Runs the requests and expects that each has this status and that no file changed. */
async function expectRefusals(status: number, routes: Route[], headers: Record<string, string>): Promise<void> {
  const before = scratch.readFile();

  for (const route of routes) expect({ ...route, headers, status: await statusOf(route, headers) }).toEqual({ ...route, headers, status });
  expect(scratch.readFile()).toBe(before);
  expect(existsSync(preferencesPath)).toBe(false);
}

test('listens on the loopback interface only', () => {
  expect(server.hostname).toBe('127.0.0.1');
});

describe('by localhost and by 127.0.0.1', () => {
  for (const name of ['localhost', '127.0.0.1']) {
    test(`${name} opens the page`, async () => {
      const response = await fetch(addressOf(name));

      expect(response.status).toBe(200);
      expect(await response.text()).toContain('<html');
    });

    test(`${name} answers each route, with the origin of the page and without one`, async () => {
      for (const headers of [JSON_HEADERS, { ...JSON_HEADERS, Origin: addressOf(name) }]) {
        for (const route of ROUTES) expect({ ...route, status: await statusOf(route, headers, name) }).toEqual({ ...route, status: 200 });
      }
    });

    test(`${name} pushes a change to an open event stream`, async () => {
      const response = await fetch(`${addressOf(name)}/api/events`);
      const events = response.body?.pipeThrough(new TextDecoderStream()).getReader();

      expect((await events?.read())?.value).toContain('"label":"Outcomes"');
      scratch.owner({ type: 'addIdea', label: 'Reuse rate' });
      expect((await events?.read())?.value).toContain('"label":"Reuse rate"');
      await events?.cancel();
    });
  }
});

test('the changes come with the board file and the revision it was opened at', async () => {
  const response = await fetch(`${addressOf('localhost')}/api/changes?since=0`);

  expect(await response.json()).toMatchObject({ revision: 1, history: [{}], opened: { boardFile: scratch.file, revision: 0 } });
});

test('a revision that is no number is refused', async () => {
  for (const path of ['/api/changes?since=abc', '/api/board?since=abc']) {
    const response = await fetch(`${addressOf('localhost')}${path}`);

    expect({ path, status: response.status, answer: await response.json() }).toEqual({ path, status: 400, answer: { error: '"since" must be a whole number from 0' } });
  }
});

test('an undo of a revision that is not the last change is refused, and none asks for the last one', async () => {
  const undo = async (body: string) => fetch(`${addressOf('localhost')}/api/undo`, { method: 'POST', headers: JSON_HEADERS, body });
  scratch.owner({ type: 'addIdea', label: 'Baseline' });
  const refused = await undo('{"revision":1}');

  expect({ status: refused.status, answer: await refused.json() }).toEqual({ status: 400, answer: { error: 'This is not your last change any more; undo the later ones first' } });
  expect(scratch.board.revision).toBe(2);
  expect(await (await undo('{"revision":2}')).json()).toMatchObject({ undone: true, summaries: ['undid: added "Baseline" (owner)'] });
  expect(await (await undo('')).json()).toMatchObject({ undone: true, summaries: ['undid: added "Outcomes" (owner)'] });
});

test('a change that cannot be written fails with the reason', async () => {
  mkdirSync(`${scratch.file}.tmp`);
  const logged = spyOn(console, 'error').mockImplementation(() => {});

  try {
    const response = await fetch(`${addressOf('localhost')}/api/actions`, { method: 'POST', headers: JSON_HEADERS, body: '{"type":"addIdea","label":"Lost"}' });

    expect(response.status).toBe(500);
    expect(await response.text()).toContain('cannot be written');
    expect(scratch.board.revision).toBe(1);
  } finally {
    logged.mockRestore();
  }
});

describe('each route refuses and changes nothing', () => {
  test('on a foreign host name', async () => {
    for (const host of ['evil.example', `evil.example:${server.port}`, 'localhost:1']) await expectRefusals(403, ROUTES, { ...JSON_HEADERS, Host: host });
  });

  test('on a foreign origin', async () => {
    for (const origin of ['https://evil.example', 'null', 'http://localhost:1']) await expectRefusals(403, ROUTES, { ...JSON_HEADERS, Origin: origin });
  });

  test('on a POST that is not JSON by its content type', async () => {
    const posts = ROUTES.filter((route) => route.method === 'POST');

    for (const contentType of ['text/plain', 'application/x-www-form-urlencoded']) await expectRefusals(415, posts, { 'Content-Type': contentType });
  });
});
