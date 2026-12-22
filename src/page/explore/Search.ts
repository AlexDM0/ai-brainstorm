import type { Board, Idea } from '../../shared/board.ts';

/** What User types to find a balloon, and which of the matches is the current one. */
export interface Search {
  query:      string;
  matchIndex: number;
}

/** The balloons to look at for a query, each once: a folded cluster stands for every match inside it. */
export function matchingNodeIds(query: string, board: Board, nodeIdOf: (idea: Idea) => string | null): string[] {
  const wanted = query.trim().toLowerCase();

  if (!wanted) return [];

  return [...new Set(board.ideas.flatMap((idea) => (idea.label.toLowerCase().includes(wanted) ? nodeIdOf(idea) ?? [] : [])))];
}

/** The next match, or the previous for a step of -1, going round at both ends. */
export function steppedSearch(search: Search, step: 1 | -1, matchCount: number): Search {
  return matchCount === 0 ? search : { ...search, matchIndex: (search.matchIndex + step + matchCount) % matchCount };
}

/** The same search among other matches: it stays at the one it was at, as long as that still matches. */
export function searchAmong(matches: string[], search: Search, previousMatches: string[]): Search {
  const matchIndex = matches.indexOf(previousMatches[search.matchIndex] ?? '');

  return { ...search, matchIndex: matchIndex >= 0 ? matchIndex : Math.max(Math.min(search.matchIndex, matches.length - 1), 0) };
}

export function matchPosition({ query, matchIndex }: Search, matchCount: number): string {
  if (!query) return '';

  return `${matchCount === 0 ? 0 : matchIndex + 1} of ${matchCount}`;
}
