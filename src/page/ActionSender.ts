import type { Action, UndoResult } from '../shared/board.ts';
import { sendActions, sendUndo } from './api.ts';
import type { Toasts } from './Toasts.ts';

export type Act = (actions: Action[], message?: string) => void;

/** What to tell about an undo that took back everything, a part, or nothing. */
export function undoOutcome({ undone, keptIn, summaries }: Pick<UndoResult, 'undone' | 'keptIn' | 'summaries'>): string {
  if (!undone) return asSentence(summaries.join('; '));

  return keptIn.length > 0 ? `Undone, except what changed since in ${keptIn.join(', ')}` : 'Undone';
}

/** The history tells what happened from halfway a sentence; on screen it stands alone. */
function asSentence(summary: string): string {
  return summary.charAt(0).toUpperCase() + summary.slice(1);
}

/** Sends what User does to the board, and tells how it went. */
export class ActionSender {
  /** `onFailure` puts back what the page showed ahead of the answer. */
  constructor(private readonly toasts: Toasts, private readonly onFailure: () => void) {}

  readonly act: Act = (actions, message) => void this.send(actions, message);

  readonly undo = (): void => {
    sendUndo()
      .then((result) => (result.undone ? this.toasts.show(undoOutcome(result)) : this.toasts.showFailure(undoOutcome(result))))
      .catch((error: Error) => this.toasts.showFailure(error.message));
  };

  private async send(actions: Action[], message?: string): Promise<void> {
    try {
      await sendActions(actions);

      if (message) this.toasts.show(message, this.undo);
    } catch (error) {
      this.toasts.showFailure(error instanceof Error ? error.message : String(error));
      this.onFailure();
    }
  }
}
