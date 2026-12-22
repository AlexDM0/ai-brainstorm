import type { ChangedLine, SourceLine } from './@types/SourceLineTypes.ts';
import { declaredName } from './DeclaredName.ts';
import { placeBelow, placeOfAddedLine, placeOfRemovedLine } from './LinePlaces.ts';
import { SourceLineUtil } from './utils/SourceLineUtil.ts';

/** Takes the added lines out and puts the removed ones back, around whatever was edited since. */
export function revertLines(source: string, added: ChangedLine[], removed: ChangedLine[]): string {
  const addedIndexes = new Set(locateAddedLines(source, added));
  const lines = SourceLineUtil.toSourceLines(source.split('\n').filter((_, index) => !addedIndexes.has(index)));

  putBackLines(lines, removed);

  return lines.map(({ text }) => text).join('\n');
}

/** The indexes of the added lines that are still in the source. */
export function locateAddedLines(source: string, added: ChangedLine[]): number[] {
  const lines = SourceLineUtil.toSourceLines(source.split('\n'));
  const located: number[] = [];
  let previousInRun: number | null = null;

  for (const [index, line] of added.entries()) {
    if (!SourceLineUtil.hasSameContext(line, added[index - 1])) previousInRun = null;
    const placeInRun: number | null = previousInRun === null ? null : placeBelow(lines, previousInRun, line.text);
    const place: number | null = placeInRun ?? placeOfAddedLine(lines, line, located.at(-1) ?? -1);
    const locatedLine = place === null ? undefined : lines[place];

    if (place === null || !locatedLine) continue;
    locatedLine.changed = true;
    located.push(place);
    previousInRun = place;
  }

  return located.sort((a, b) => a - b);
}

function putBackLines(lines: SourceLine[], removed: ChangedLine[]): void {
  let previous = -1;
  let previousInRun: number | null = null;

  for (const [index, line] of removed.entries()) {
    if (!SourceLineUtil.hasSameContext(line, removed[index - 1])) previousInRun = null;
    const place: number | null = previousInRun === null ? (placeOfRemovedLine(lines, line, previous) ?? placeAtEnd(lines, line)) : previousInRun + 1;

    if (place === null) continue;
    const lineAtPlace = lines[place];

    if (lineAtPlace?.text === line.text && !lineAtPlace.changed) lineAtPlace.changed = true;
    else lines.splice(place, 0, { text: line.text, changed: true });
    previous = place;
    previousInRun = place;
  }
}

/** A whole model can stand anywhere; any other line whose surroundings are gone stays out. */
function placeAtEnd(lines: SourceLine[], line: ChangedLine): number | null {
  if (declaredName(line.text) === null) return null;

  if (lines.at(-1)?.text.trim()) lines.push({ text: '', changed: true });

  return lines.length;
}
