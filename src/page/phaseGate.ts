import type { Action, Board, Decision, Phase } from '../shared/board.ts';
import { renderAroundFocus } from './FieldFocus.ts';
import { planIsBeingWritten } from './GoToPlan.ts';
import { escapeHtml, htmlElement } from './markup.ts';

type Act = (actions: Action[]) => void;

const handledStates = new Set(['decided', 'dropped', 'parked']);

export function whatComesBeforePlan(board: Board, open: Decision[]): string {
  if (board.decisions.length === 0) return 'No decisions have been made yet.';

  if (!board.decisionsStarted) return 'Deciding has not started yet.';

  return `${open.length} ${open.length === 1 ? 'decision is' : 'decisions are'} still open.`;
}

/**
 * Decide and Plan open only when they have something to show. Until then, the tab shows a small popover under itself
 * that says what comes first, and the view stays where it is.
 */
export class PhaseGate {
  private readonly popoverPlace = htmlElement('<div></div>');
  private popover: HTMLElement | null = null;

  constructor(private readonly draftDecisions: () => void) {
    document.body.append(this.popoverPlace);
    document.addEventListener('pointerdown', (event) => {
      if (this.popover && event.target instanceof Node && !this.popover.contains(event.target)) this.close();
    });
  }

  isOpen(): boolean {
    return this.popover !== null;
  }

  close(): void {
    this.popover?.remove();
    this.popover = null;
  }

  /** Switches to the phase when it can be shown; otherwise opens the popover under its tab. */
  request(phase: Phase, board: Board, act: Act): void {
    if (!this.openWhenBlocked(phase, board, act)) act([{ type: 'setPhase', phase }]);
  }

  /** Refreshes an open popover, which goes away once its phase can be shown. */
  refresh(board: Board, act: Act): void {
    if (!this.popover) return;
    const phase = this.popover.dataset.phase === 'plan' ? 'plan' : 'decide';
    renderAroundFocus(this.popoverPlace, () => this.openWhenBlocked(phase, board, act));
  }

  /** Gives whether the phase has to wait; the popover under its tab then says for what. */
  private openWhenBlocked(phase: Phase, board: Board, act: Act): boolean {
    this.close();
    const blocked = phase === 'decide' ? this.decideBlocked(board, act) : phase === 'plan' ? this.planBlocked(board, act) : null;

    if (!blocked) return false;
    const tab = document.querySelector<HTMLElement>(`.phase[data-phase="${phase}"]`);
    const bounds = tab?.getBoundingClientRect();

    blocked.style.top = `${(bounds?.bottom ?? 48) + 8}px`;
    blocked.style.right = `${Math.max(window.innerWidth - (bounds?.right ?? window.innerWidth - 24), 12)}px`;
    this.popoverPlace.append(blocked);
    this.popover = blocked;

    return true;
  }

  private decideBlocked(board: Board, act: Act): HTMLElement | null {
    if (board.decisions.length > 0) return null;

    if (board.decisionListRequested) {
      return htmlElement(`<div class="popover compact phase-popover" data-phase="decide" role="status">
        <h3><span class="spinner" aria-hidden="true"></span>Claude is drafting the decisions</h3>
        <p>Claude starts as soon as it sees the request. Without the change watcher, that is Claude’s next turn in the chat.</p>
      </div>`);
    }

    const popover = htmlElement(`<div class="popover compact phase-popover first-decisions" data-phase="decide" role="dialog">
      <h3>No decisions yet</h3>
      <p>${board.modelStarted ? 'Tell Claude in the chat that deciding starts, or ask for the list here.' : 'Draft the list now, or model the data first.'}</p>
      <div class="actions"><button type="button" class="button primary" data-answer="draft" data-focus-key="draftDecisions">Draft the decisions</button>${board.modelStarted ? '' : '<button type="button" class="button" data-answer="model" data-focus-key="startModelling">Model the data first</button>'}</div>
    </div>`);

    popover.querySelector('[data-answer="draft"]')?.addEventListener('click', () => {
      this.close();
      this.draftDecisions();
    });
    popover.querySelector('[data-answer="model"]')?.addEventListener('click', () => {
      this.close();
      act([{ type: 'startModelling' }]);
    });

    return popover;
  }

  private planBlocked(board: Board, act: Act): HTMLElement | null {
    if (board.plan || planIsBeingWritten(board)) return null;
    const open = board.decisions.filter((decision) => !handledStates.has(decision.state));
    const nothingDecided = !board.decisionsStarted || board.decisions.length === 0;

    if (!nothingDecided && open.length === 0) {
      const popover = htmlElement(`<div class="popover compact phase-popover" data-phase="plan" role="dialog">
        <h3>Not written yet</h3>
        <p>Every decision is settled.</p>
        <div class="actions"><button type="button" class="button primary" data-focus-key="requestPlan">Write the plan</button></div>
      </div>`);

      popover.querySelector('button')!.addEventListener('click', () => {
        this.close();
        act([{ type: 'requestPlan' }]);
      });

      return popover;
    }

    const firstOpen = nothingDecided ? undefined : open[0];
    const linkLabel = firstOpen ? `${escapeHtml(firstOpen.id)} · ${escapeHtml(firstOpen.title)}` : 'Go to Decide';
    const focusKey = firstOpen ? `openDecision ${escapeHtml(firstOpen.id)}` : 'goToDecide';

    const popover = htmlElement(`<div class="popover compact phase-popover" data-phase="plan" role="dialog">
      <h3>Not available yet</h3>
      <p>${whatComesBeforePlan(board, open)} Settle the decisions first.</p>
      <div class="actions"><button type="button" class="button" data-focus-key="${focusKey}">${linkLabel}</button></div>
    </div>`);

    popover.querySelector('button')!.addEventListener('click', () => {
      this.close();

      if (firstOpen) act([{ type: 'focusDecision', decision: firstOpen.id }, { type: 'setPhase', phase: 'decide' }]);
      else this.request('decide', board, act);
    });

    return popover;
  }
}
