import { type Board, PHASES, type Phase } from '../shared/board.ts';
import { partOf } from './markup.ts';

/** The Model step is optional: it has a tab, and a key, only once it was asked for. */
export function visiblePhases(modelStarted: boolean): Phase[] {
  return PHASES.filter((phase) => phase !== 'model' || modelStarted);
}

/** The tabs in the top bar, each with the number that is its key. */
export class PhaseTabs {
  private readonly tabs: { phase: Phase; button: HTMLElement }[];

  constructor(control: HTMLElement, onChoose: (phase: Phase) => void) {
    this.tabs = PHASES.map((phase) => ({ phase, button: partOf(control, `[data-phase="${phase}"]`) }));

    for (const { phase, button } of this.tabs) button.addEventListener('click', () => onChoose(phase));
  }

  render(board: Board): void {
    const phases = visiblePhases(board.modelStarted);

    for (const { phase, button } of this.tabs) {
      const isActive = phase === board.phase;
      const position = phases.indexOf(phase);
      button.hidden = position < 0;
      partOf(button, 'kbd').textContent = String(position + 1);
      button.classList.toggle('active', isActive);
      button.setAttribute('aria-pressed', String(isActive));
    }
  }
}
