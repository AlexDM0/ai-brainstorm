import { type Board, type HoldingPlace, type IdeaPlace, isHoldingPlace } from '../../shared/board.ts';

const FRESH_MILLISECONDS = 4000;
const FADING_MARGIN_MILLISECONDS = 50;

export interface PlaceChange {
  ideaId: string;
  /** Null for an idea that is new. */
  from:   IdeaPlace | null;
  to:     IdeaPlace;
}

export function placeChanges(previous: Board, next: Board): PlaceChange[] {
  const previousPlaces = new Map(previous.ideas.map((idea) => [idea.id, idea.place]));

  return next.ideas.flatMap((idea) => {
    const from = previousPlaces.get(idea.id) ?? null;

    return from === idea.place ? [] : [{ ideaId: idea.id, from, to: idea.place }];
  });
}

/** Which ideas moved, and which holding lists grew, in the last few seconds; these are marked on the page for that long. */
export class RecentChanges {
  private readonly freshUntil = new Map<string, number>();
  private readonly risenUntil = new Map<HoldingPlace, number>();
  private fadingTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly onFaded: () => void) {}

  note(previous: Board, next: Board): void {
    const until = Date.now() + FRESH_MILLISECONDS;

    for (const { ideaId, from, to } of placeChanges(previous, next)) {
      this.freshUntil.set(ideaId, until);

      if (from && isHoldingPlace(from)) this.risenUntil.delete(from);

      if (isHoldingPlace(to)) this.risenUntil.set(to, until);
    }

    clearTimeout(this.fadingTimer);
    this.fadingTimer = setTimeout(this.onFaded, FRESH_MILLISECONDS + FADING_MARGIN_MILLISECONDS);
  }

  freshIdeaIds(): string[] {
    return stillMarked(this.freshUntil);
  }

  risenPlaces(): HoldingPlace[] {
    return stillMarked(this.risenUntil);
  }
}

function stillMarked<Marked>(until: Map<Marked, number>): Marked[] {
  const now = Date.now();

  return [...until].flatMap(([marked, end]) => (end > now ? [marked] : []));
}
