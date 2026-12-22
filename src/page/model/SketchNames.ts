import type { Action, ActionResult, Sketch } from '../../shared/board.ts';
import { ActionRefusedError } from '../api.ts';
import type { SketchBoard } from './SketchDrafts.ts';

export interface SketchNamesOptions {
  rename(sketchId: string, name: string): Promise<ActionResult | null>;
  onFailure(cause: unknown): void;
}

interface GivenName {
  name:             string;
  isSending:        boolean;
  /** The board revision that holds the name; null until the server answered. A board that shows the same name proves nothing. */
  answeredRevision: number | null;
}

/** The names User gave that the board does not show yet. One that could not be sent goes again with the next board. */
export class SketchNames {
  private readonly givenNames = new Map<string, GivenName>();
  private lastRequest: Promise<void> = Promise.resolve();

  constructor(private readonly options: SketchNamesOptions) {}

  nameOf(sketch: Sketch): string {
    return this.givenNames.get(sketch.id)?.name ?? sketch.name;
  }

  rename(sketchId: string, name: string): void {
    const given: GivenName = { name, isSending: false, answeredRevision: null };
    this.givenNames.set(sketchId, given);
    this.send(sketchId, given);
  }

  receive({ revision, sketches }: SketchBoard): void {
    for (const [sketchId, given] of this.givenNames) {
      const isGone = !sketches.some((sketch) => sketch.id === sketchId);
      const isOnBoard = given.answeredRevision !== null && revision >= given.answeredRevision;

      if (isGone || isOnBoard) this.givenNames.delete(sketchId);
      else if (given.answeredRevision === null && !given.isSending) this.send(sketchId, given);
    }
  }

  /** Resolves once every name was tried, also when that failed. */
  areSent(): Promise<void> {
    return this.lastRequest;
  }

  unsentRenames(): Extract<Action, { type: 'renameSketch' }>[] {
    return [...this.givenNames].flatMap(([sketch, { name, answeredRevision }]) => (answeredRevision === null ? [{ type: 'renameSketch', sketch, name }] : []));
  }

  private send(sketchId: string, given: GivenName): void {
    given.isSending = true;
    this.lastRequest = this.lastRequest.then(() => this.deliver(sketchId, given));
  }

  private async deliver(sketchId: string, given: GivenName): Promise<void> {
    const isStillGiven = () => this.givenNames.get(sketchId) === given;

    if (!isStillGiven()) return;

    try {
      const answer = await this.options.rename(sketchId, given.name);
      given.answeredRevision = answer?.revision ?? 0;
    } catch (error) {
      if (error instanceof ActionRefusedError && isStillGiven()) this.givenNames.delete(sketchId);
      this.options.onFailure(error);
    } finally {
      given.isSending = false;
    }
  }
}
