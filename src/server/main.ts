import { resolve } from 'node:path';
import boardPage from '../page/index.html';
import type { Board } from '../shared/board.ts';
import { readPreferences, writePreferences } from './adapters/PreferencesFile.ts';
import { BoardFileError } from './adapters/board-file/BoardFileError.ts';
import { readActionRequest } from './adapters/requests/ActionRequest.ts';
import { readPreferencesRequest } from './adapters/requests/PreferencesRequest.ts';
import { BoardStore } from './store/BoardStore.ts';
import { BoardActionError } from './transaction/BoardActionError.ts';

const boardFilePath = resolve(process.argv[2] ?? process.env.BOARD_FILE ?? 'board.json');
const port = Number(process.env.PORT ?? 4400);
const store = openStore();

/** One file beside the board's code, shared by every session on every port, so a preference follows the owner. */
const preferencesPath = resolve(import.meta.dir, '../../user-preferences.json');
const heartbeatMilliseconds = 15_000;

function openStore(): BoardStore {
  try {
    return new BoardStore(boardFilePath, process.env.TOPIC ?? 'Untitled brainstorm');
  } catch (error) {
    if (!(error instanceof BoardFileError)) throw error;
    console.error(error.message);
    process.exit(1);
  }
}

function errorResponse(cause: unknown): Response {
  if (cause instanceof BoardActionError) return Response.json({ error: cause.message }, { status: 400 });

  if (cause instanceof SyntaxError) return Response.json({ error: `Body is not valid JSON: ${cause.message}` }, { status: 400 });
  console.error(cause);

  return Response.json({ error: 'Internal error' }, { status: 500 });
}

function boardResponse(board: Board) {
  return { ...board, canUndo: store.canUndo() };
}

function liveBoardStream(): Response {
  const encoder = new TextEncoder();
  let unsubscribe = () => {};
  let heartbeat: ReturnType<typeof setInterval> | undefined;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (board: Board) => controller.enqueue(encoder.encode(`event: board\ndata: ${JSON.stringify(boardResponse(board))}\n\n`));
      send(store.current());
      unsubscribe = store.subscribe(send);
      heartbeat = setInterval(() => controller.enqueue(encoder.encode(': heartbeat\n\n')), heartbeatMilliseconds);
    },
    cancel() {
      unsubscribe();
      clearInterval(heartbeat);
    },
  });

  return new Response(stream, {
    headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' },
  });
}

const server = Bun.serve({
  port,
  idleTimeout: 0,
  development: process.env.NODE_ENV !== 'production',
  routes:      {
    '/':          boardPage,
    '/api/board': {
      GET: (request) => {
        const since = new URL(request.url).searchParams.get('since');

        return Response.json(since === null ? boardResponse(store.current()) : store.changesSince(Number(since)));
      },
    },
    '/api/changes': {
      GET: (request) => Response.json(store.changesSince(Number(new URL(request.url).searchParams.get('since') ?? 0))),
    },
    '/api/actions': {
      POST: async (request) => {
        try {
          const { actions, actor } = readActionRequest(await request.json());

          return Response.json(store.apply(actions, actor));
        } catch (error) {
          return errorResponse(error);
        }
      },
    },
    '/api/undo': {
      POST: () => {
        try {
          return Response.json(store.undo());
        } catch (error) {
          return errorResponse(error);
        }
      },
    },
    '/api/events':      { GET: () => liveBoardStream() },
    '/api/preferences': {
      GET:  () => Response.json(readPreferences(preferencesPath)),
      POST: async (request) => {
        try {
          return Response.json(writePreferences(preferencesPath, readPreferencesRequest(await request.json())));
        } catch (error) {
          return errorResponse(error);
        }
      },
    },
  },
  fetch: () => Response.json({ error: 'Not found' }, { status: 404 }),
});

console.log(`Board on ${server.url} — state in ${boardFilePath}`);
