import type { Action, UndoResult } from '../shared/board.ts';
import { sendActions, sendUndo } from './api.ts';
import type { Toasts } from './Toasts.ts';

/** Gives whether the server took the actions; it never rejects. */
export type Act = (actions: Action[], message?: string) => Promise<boolean>;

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
  constructor(private readonly toasts: Pick<Toasts, 'show' | 'showFailure'>, private readonly onFailure: () => void) {}

  readonly act: Act = (actions, message) => this.send(actions, message);

  /** Takes back the last change, whichever that is. */
  readonly undo = (): void => void this.takeBack();

  /** With a revision, takes back only the change that made it. */
  private async takeBack(revision?: number): Promise<void> {
    try {
      const result = await sendUndo(revision);

      if (result.undone) this.toasts.show(undoOutcome(result));
      else this.toasts.showFailure(undoOutcome(result));
    } catch (error) {
      this.toasts.showFailure(error instanceof Error ? error.message : String(error));
    }
  }

  private async send(actions: Action[], message?: string): Promise<boolean> {
    try {
      const { revision } = await sendActions(actions);

      if (message) this.toasts.show(message, () => void this.takeBack(revision));

      return true;
    } catch (error) {
      this.toasts.showFailure(error instanceof Error ? error.message : String(error));
      this.onFailure();

      return false;
    }
  }
}
