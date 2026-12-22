import boardPage from '../page/index.html';
import type { Board, ServedChanges } from '../shared/board.ts';
import { readPreferences, writePreferences } from './adapters/PreferencesFile.ts';
import { BoardFileError } from './adapters/board-file/BoardFileError.ts';
import { readActionRequest } from './adapters/requests/ActionRequest.ts';
import { readPreferencesRequest } from './adapters/requests/PreferencesRequest.ts';
import { type RequestRefusal, requestRefusalFor } from './adapters/requests/RequestGuard.ts';
import { readSince } from './adapters/requests/SinceRequest.ts';
import { readUndoRequest } from './adapters/requests/UndoRequest.ts';
import type { BoardStore } from './store/BoardStore.ts';
import { BoardActionError } from './transaction/BoardActionError.ts';

const LOOPBACK_ADDRESS = '127.0.0.1';
const HEARTBEAT_MILLISECONDS = 15_000;

const REFUSAL_ANSWERS: Record<RequestRefusal, { status: number; error: string }> = {
  foreignHost:   { status: 403, error: 'The board answers only on localhost, 127.0.0.1 or [::1], with its own port' },
  foreignOrigin: { status: 403, error: 'The board takes no requests from another page' },
  notJson:       { status: 415, error: 'A POST must have the header Content-Type: application/json' },
};

export interface BoardServerSettings {
  store:           BoardStore;
  preferencesPath: string;
  /** 0 takes a free port. */
  port:            number;
  isDevelopment:   boolean;
}

type Answer = (request: Request) => Response | Promise<Response>;

type GuardedAnswer = (request: Request, server: Bun.Server<undefined>) => Response | Promise<Response>;

function errorResponse(cause: unknown): Response {
  if (cause instanceof BoardActionError) return Response.json({ error: cause.message }, { status: 400 });

  if (cause instanceof SyntaxError) return Response.json({ error: `Body is not valid JSON: ${cause.message}` }, { status: 400 });
  console.error(cause);

  if (cause instanceof BoardFileError) return Response.json({ error: cause.message }, { status: 500 });

  return Response.json({ error: 'Internal error' }, { status: 500 });
}

function guarded(answer: Answer): GuardedAnswer {
  return (request, server) => {
    const { method, headers } = request;
    const refusal = requestRefusalFor({ method, host: headers.get('host'), origin: headers.get('origin'), contentType: headers.get('content-type') }, server.port ?? 0);

    if (refusal === null) return answer(request);
    const { status, error } = REFUSAL_ANSWERS[refusal];

    return Response.json({ error }, { status });
  };
}

/** The API goes through here as a whole, so a new route cannot miss the guard. */
function guardedRoutes<Path extends string>(routes: Record<Path, Partial<Record<'GET' | 'POST', Answer>>>): Record<Path, Partial<Record<'GET' | 'POST', GuardedAnswer>>> {
  const entries = Object.entries<Partial<Record<'GET' | 'POST', Answer>>>(routes).map(([path, answers]) => [
    path,
    Object.fromEntries(Object.entries(answers).map(([method, answer]) => [method, guarded(answer)])),
  ]);

  return Object.fromEntries(entries);
}

/** Serves the page and the API of one board, to this machine only. */
export function serveBoard({ store, preferencesPath, port, isDevelopment }: BoardServerSettings): Bun.Server<undefined> {
  function boardResponse(board: Board) {
    return { ...board, canUndo: store.canUndo() };
  }

  function changesResponse(since: string): Response {
    try {
      const changes: ServedChanges = { ...store.changesSince(readSince(since)), opened: store.opened };

      return Response.json(changes);
    } catch (error) {
      return errorResponse(error);
    }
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
        heartbeat = setInterval(() => controller.enqueue(encoder.encode(': heartbeat\n\n')), HEARTBEAT_MILLISECONDS);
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

  const apiRoutes = guardedRoutes({
    '/api/board': {
      GET: (request) => {
        const since = new URL(request.url).searchParams.get('since');

        return since === null ? Response.json(boardResponse(store.current())) : changesResponse(since);
      },
    },
    '/api/changes': {
      GET: (request) => changesResponse(new URL(request.url).searchParams.get('since') ?? '0'),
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
      POST: async (request) => {
        try {
          return Response.json(store.undo(readUndoRequest(await request.text())));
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
  });

  return Bun.serve({
    port,
    hostname:    LOOPBACK_ADDRESS,
    idleTimeout: 0,
    development: isDevelopment,
    routes:      { '/': boardPage, ...apiRoutes },
    fetch:       () => Response.json({ error: 'Not found' }, { status: 404 }),
  });
}
