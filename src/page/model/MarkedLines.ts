import type { Issue, SketchName, Token } from '../../lib/model-language/ModelLanguageInterface.ts';
import { locateAddedLines } from '../../lib/source-lines/SourceLinesInterface.ts';
import type { Author } from '../../shared/board.ts';
import { type SketchReading, outsideReferencesTo } from './SketchReadings.ts';

/** The one thing worth telling beside a line. */
export type LineNote =
  | { kind: 'said' }
  | { kind: 'issue'; issue: Issue }
  | { kind: 'proposed' }
  | { kind: 'open' }
  | { kind: 'from'; home: SketchName; modelName: string }
  | { kind: 'usedIn'; sketchNames: string[] };

export interface MarkedLine {
  tokens: Token[];
  /** Whose line it is while that still matters: said by User and not modelled, or written by Claude and not kept. */
  author: Author | null;
  note:   LineNote | null;
}

/** Every line of a sketch with what stands beside it, the most pressing note first. */
export function markedLines(reading: SketchReading, readings: SketchReading[]): MarkedLine[] {
  const { sketch, parsed } = reading;
  const proposedLines = new Set(sketch.changes.flatMap((change) => (change.state === 'proposed' ? locateAddedLines(sketch.source, change.added, change.modelNames) : [])));
  const outsideReferences = outsideReferencesTo(sketch.id, readings);

  const noteFor = (tokens: Token[], line: number): LineNote | null => {
    if (tokens.some((token) => token.kind === 'said')) return { kind: 'said' };
    const issues = parsed.issues.filter((candidate) => candidate.line === line);
    const issue = issues.find((candidate) => candidate.level === 'error') ?? issues[0];

    if (issue) return { kind: 'issue', issue };

    if (proposedLines.has(line) && !proposedLines.has(line - 1)) return { kind: 'proposed' };

    if (tokens.some((token) => token.kind === 'open')) return { kind: 'open' };

    for (const { home, text } of tokens) if (home) return { kind: 'from', home, modelName: text };
    const declaredNames = new Set(tokens.flatMap((token) => (token.kind === 'name' ? [token.text] : [])));
    const sketchNames = new Set(outsideReferences.flatMap((reference) => (declaredNames.has(reference.target) ? [reference.sketchName] : [])));

    return sketchNames.size > 0 ? { kind: 'usedIn', sketchNames: [...sketchNames] } : null;
  };

  return parsed.lines.map((tokens, line) => {
    const note = noteFor(tokens, line);

    return { tokens, author: note?.kind === 'said' ? 'owner' : proposedLines.has(line) ? 'claude' : null, note };
  });
}
