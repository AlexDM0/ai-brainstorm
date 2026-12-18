import type { Action, ActionResult, Board } from '../shared/board.ts';

export type LiveBoard = Board & { canUndo: boolean };

export type { ActionResult };

interface ActionAnswer extends ActionResult {
  error?: string;
}

async function postJson(path: string, serializedBody: string): Promise<ActionResult> {
  const response = await fetch(path, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    serializedBody,
  });

  const payload: ActionAnswer = await response.json();

  if (!response.ok) throw new Error(payload.error ?? `Request failed with ${response.status}`);

  return payload;
}

export function sendActions(actions: Action[]): Promise<ActionResult> {
  return postJson('/api/actions', JSON.stringify({ actor: 'owner', actions }));
}

export function sendUndo(): Promise<ActionResult> {
  return postJson('/api/undo', '{}');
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
