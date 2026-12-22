import type { Action, ActionResult, Board, UndoResult, UserPreferences } from '../shared/board.ts';

export type LiveBoard = Board & { canUndo: boolean };

export type { ActionResult };

const BAD_REQUEST_STATUS = 400;

/** The server read the actions and turned them down, so sending the same ones again cannot help. */
export class ActionRefusedError extends Error {}

async function postJson<Answer extends object>(path: string, serializedBody: string, outlivesPage = false): Promise<Answer> {
  const response = await fetch(path, {
    method:    'POST',
    headers:   { 'Content-Type': 'application/json' },
    body:      serializedBody,
    keepalive: outlivesPage,
  });

  const payload: Answer & { error?: string } = await response.json();

  if (response.status === BAD_REQUEST_STATUS) throw new ActionRefusedError(payload.error ?? 'The board refused this');

  if (!response.ok) throw new Error(payload.error ?? `Request failed with ${response.status}`);

  return payload;
}

/** `outlivesPage` lets the request finish while the page closes; the browser caps such a request at 64 KB. */
export function sendActions(actions: Action[], outlivesPage = false): Promise<ActionResult> {
  return postJson('/api/actions', JSON.stringify({ actor: 'owner', actions }), outlivesPage);
}

/** Without a revision, the last change is undone; with one, only when that change made it. */
export function sendUndo(revision?: number): Promise<UndoResult> {
  return postJson('/api/undo', JSON.stringify({ revision }));
}

export async function readBoard(): Promise<LiveBoard> {
  const response = await fetch('/api/board');

  if (!response.ok) throw new Error(`Request failed with ${response.status}`);
  const board: LiveBoard = await response.json();

  return board;
}

export async function readPreferences(): Promise<UserPreferences> {
  const response = await fetch('/api/preferences');

  if (!response.ok) throw new Error(`Request failed with ${response.status}`);
  const preferences: UserPreferences = await response.json();

  return preferences;
}

export function savePreferences(preferences: UserPreferences): Promise<UserPreferences> {
  return postJson('/api/preferences', JSON.stringify(preferences));
}

/** Calls `onBoard` with the whole board on connect and after every change; EventSource reconnects by itself. */
export function followBoard(onBoard: (board: LiveBoard) => void, onConnectionChange: (connected: boolean) => void): void {
  const source = new EventSource('/api/events');
  source.addEventListener('board', (event) => {
    if (!(event instanceof MessageEvent)) return;
    const board: LiveBoard = JSON.parse(event.data);

    onBoard(board);
  });
  source.addEventListener('open', () => onConnectionChange(true));
  source.addEventListener('error', () => onConnectionChange(false));
}
