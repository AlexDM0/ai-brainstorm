import type { Assumption } from '../shared/board.ts';

/** Which working assumptions User unticked. They go by their text, since Claude can move them in the list. */
export class AssumptionTicks {
  private knownTexts = new Set<string>();
  private readonly untickedTexts = new Set<string>();

  /** Claude may have reworded an unticked assumption that is gone, so every text that is new beside it starts unticked. */
  follow(assumptions: Assumption[]): void {
    const texts = new Set(assumptions.map((assumption) => assumption.text));
    const goneTexts = [...this.untickedTexts].filter((text) => !texts.has(text));

    if (goneTexts.length > 0) {
      for (const text of texts) if (!this.knownTexts.has(text)) this.untickedTexts.add(text);
    }

    for (const text of goneTexts) this.untickedTexts.delete(text);
    this.knownTexts = texts;
  }

  isTicked(assumption: Assumption): boolean {
    return !this.untickedTexts.has(assumption.text);
  }

  setTicked(assumption: Assumption, isTicked: boolean): void {
    if (isTicked) this.untickedTexts.delete(assumption.text);
    else this.untickedTexts.add(assumption.text);
  }

  /** The positions of what "Confirm ticked" confirms. */
  indicesToConfirm(assumptions: Assumption[]): number[] {
    return assumptions.flatMap((assumption, index) => (!assumption.confirmed && !assumption.pulledOut && this.isTicked(assumption) ? [index] : []));
  }
}
