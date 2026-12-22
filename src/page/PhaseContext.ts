import type { Board } from '../shared/board.ts';
import type { Act } from './ActionSender.ts';
import type { AssumptionTicks } from './AssumptionTicks.ts';
import type { CommentDrafts } from './CommentDrafts.ts';
import type { Drafts } from './Drafts.ts';
import type { ResearchDisclosures } from './ResearchDisclosures.ts';

/** What the Decide and Plan views get from the page. The drafts and ticks outlive a render, so a change from Claude never wipes them. */
export interface PhaseContext {
  board:               Board;
  act:                 Act;
  /** The answers in Decide. */
  drafts:              Drafts;
  assumptionTicks:     AssumptionTicks;
  commentDrafts:       CommentDrafts;
  /** For the research on the cards in Decide. */
  researchDisclosures: ResearchDisclosures;
  showResearch(researchIds: string[]): void;
  /** Renders the phase in view with the newest board, also when a later one arrived than this. */
  rerender(): void;
}
