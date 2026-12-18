import { resolve } from 'node:path';
import boardPage from '../page/index.html';
import type { Action, Author, Board, UserPreferences } from '../shared/board.ts';
import { BoardActionError, BoardStore } from './boardStore.ts';
import { readPreferences, writePreferences } from './preferences.ts';

const boardFilePath = resolve(process.argv[2] ?? process.env.BOARD_FILE ?? 'board.json');
const port = Number(process.env.PORT ?? 4400);
const store = new BoardStore(boardFilePath, process.env.TOPIC ?? 'Untitled brainstorm');
const heartbeatMilliseconds = 15_000;

interface ActionRequest {
  actor?:  Author;
  actions: Action[];
}

function readActor(value: Author | undefined): Author {
  return value === 'owner' ? 'owner' : 'claude';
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
          // The store checks every field of every action and answers a missing or wrong one with a 400.
          const body: ActionRequest | Action | Action[] = await request.json();
          let actions: Action[];
          let actor: Author = 'claude';

          if (Array.isArray(body)) actions = body;
          else if ('actions' in body) {
            actions = body.actions;
            actor = readActor(body.actor);
          } else {
            actions = [body];
          }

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
      GET:  () => Response.json(readPreferences()),
      POST: async (request) => {
        try {
          const change: Partial<UserPreferences> = await request.json();

          return Response.json(writePreferences(change));
        } catch (error) {
          return errorResponse(error);
        }
      },
    },
  },
  fetch: () => Response.json({ error: 'Not found' }, { status: 404 }),
});

console.log(`Board on ${server.url} — state in ${boardFilePath}`);
