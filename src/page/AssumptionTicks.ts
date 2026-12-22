import type { Assumption, AssumptionReference } from '../shared/board.ts';

/** Which working assumptions User unticked. They go by their text, since Claude can move them in the list. */
export class AssumptionTicks {
  private knownTexts = new Set<string>();
  private readonly untickedTexts = new Set<string>();

  /**
   * Claude may have reworded an unticked assumption that is gone, so every text that is new beside it starts unticked.
   * The gone text stays unticked too, since Claude can bring it back.
   */
  follow(assumptions: Assumption[]): void {
    const texts = new Set(assumptions.map((assumption) => assumption.text));
    const anUntickedOneLeft = [...this.knownTexts].some((text) => this.untickedTexts.has(text) && !texts.has(text));

    if (anUntickedOneLeft) {
      for (const text of texts) if (!this.knownTexts.has(text)) this.untickedTexts.add(text);
    }

    this.knownTexts = texts;
  }

  isTicked(assumption: Assumption): boolean {
    return !this.untickedTexts.has(assumption.text);
  }

  setTicked(assumption: Assumption, isTicked: boolean): void {
    if (isTicked) this.untickedTexts.delete(assumption.text);
    else this.untickedTexts.add(assumption.text);
  }

  /** What "Confirm ticked" confirms. */
  assumptionsToConfirm(assumptions: Assumption[]): AssumptionReference[] {
    return assumptions.flatMap((assumption, index) => (!assumption.confirmed && !assumption.pulledOut && this.isTicked(assumption) ? [{ index, text: assumption.text }] : []));
  }
}
