import type { Board } from '../shared/board.ts';
import type { Act } from './ActionSender.ts';

/** What the Decide and Plan views get from the page. */
export interface PhaseContext {
  board:  Board;
  act:    Act;
  /** Text typed but not sent yet, kept across re-renders so a change from Claude never wipes it. */
  drafts: Map<string, string>;
  showResearch(researchIds: string[]): void;
  rerender(): void;
}
