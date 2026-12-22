import type { Action, ActionResult } from '../../shared/board.ts';

export type SendAction = (actions: Action[], outlivesPage: boolean) => Promise<ActionResult>;

/**
 * Sends each action in a request of its own, so that one that is refused takes no other along. The browser caps what may
 * be under way while a page closes, so the smallest go first: then most of them fit.
 */
export function sendBeforeClosing(actions: Action[], send: SendAction): void {
  const sizeOf = (action: Action) => JSON.stringify(action).length;

  for (const action of [...actions].sort((a, b) => sizeOf(a) - sizeOf(b))) void send([action], true).catch(() => {});
}
