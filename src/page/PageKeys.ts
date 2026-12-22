import type { Phase } from '../shared/board.ts';
import { visiblePhases } from './PhaseTabs.ts';

export type PageCommand =
  | { kind: 'toggleHelp' }
  | { kind: 'backOut' }
  | { kind: 'showPhase'; phase: Phase }
  | { kind: 'undo' }
  | { kind: 'typeOtherAnswer' }
  /** The page takes the key, so that nothing else acts on it. */
  | { kind: 'doNothing' };

/** What a key can act on at the moment it is pressed, outside a text field. */
export interface PageSituation {
  /** None until the first board arrives. */
  board:            { phase: Phase; modelStarted: boolean } | null;
  /** A dialog asks something first. */
  isAsking:         boolean;
  /** No button, card or field has the focus. */
  focusIsOnPage:    boolean;
  otherAnswerShows: boolean;
}

/** What a key means on every page, or on the one in view when that is not Explore; null leaves it to that page or the browser. */
export function pageCommandFor({ key, shiftKey }: Pick<KeyboardEvent, 'key' | 'shiftKey'>, situation: PageSituation): PageCommand | null {
  if (key === '?' || key === '`') return { kind: 'toggleHelp' };

  if (key === 'Escape') return { kind: 'backOut' };
  const { board, isAsking, focusIsOnPage, otherAnswerShows } = situation;

  if (!board || isAsking) return null;
  const phase = visiblePhases(board.modelStarted)[Number(key) - 1];

  if (phase) return phase === board.phase ? { kind: 'doNothing' } : { kind: 'showPhase', phase };

  if (board.phase !== 'explore' && key.toLowerCase() === 'z') return { kind: 'undo' };

  if (board.phase === 'decide' && key === 'Tab' && !shiftKey && focusIsOnPage && otherAnswerShows) return { kind: 'typeOtherAnswer' };

  return null;
}
