import { commonLines, declaredName, mergeSources } from '../lib/source-lines/SourceLinesInterface.ts';

/** Null where both sides changed the same lines: the merge then depends on which one wins. Where they only insert at one spot, just the order does. */
export function mergeUnlessClash(base: string, current: string, given: string): string | null {
  const merged = mergeSources(base, current, given);

  return holdSameLines(merged, mergeSources(base, given, current)) ? merged : null;
}

/**
 * For the last words of a page that closes, which nobody can send again. Lines that others added between lines that User
 * deleted are no clash: both sides get what they want.
 */
export function mergeTypedSource(base: string, others: string, typed: string): string | null {
  const merged = mergeUnlessClash(base, others, typed);

  if (merged !== null) return merged;
  const typedFirst = mergeSources(base, typed, others);

  return keepsEveryLineOf(others, base, typedFirst) ? typedFirst : null;
}

/** What a page has after it took in what others changed: in the order of the server, and User's words where they clash. */
export function sourceOnPage(base: string, others: string, typed: string): string {
  return mergeTypedSource(base, others, typed) ?? mergeSources(base, typed, others);
}

/** Blank lines do not count: how many stand between two models depends on the order of the models. */
function holdSameLines(first: string, second: string): boolean {
  const [firstLines, secondLines] = [first, second].map((source) => source.split('\n').filter((line) => line.trim()).sort().join('\n'));

  return firstLines === secondLines;
}

/** Others only added lines, and each is still in the model that it was added to, which User may have deleted. */
function keepsEveryLineOf(others: string, base: string, merged: string): boolean {
  const baseLines = base.split('\n');
  const otherLines = others.split('\n');
  const unchangedIndexes = new Set(commonLines(baseLines, otherLines).map(([, otherIndex]) => otherIndex));
  const mergedLines = new Set(linesBelowTheirModel(merged.split('\n')));

  return unchangedIndexes.size === baseLines.length
    && linesBelowTheirModel(otherLines).every((line, index) => unchangedIndexes.has(index) || otherLines[index]?.trim() === '' || mergedLines.has(line));
}

function linesBelowTheirModel(lines: string[]): string[] {
  let modelName = '';

  return lines.map((line) => {
    modelName = declaredName(line) ?? modelName;

    return `${modelName}\n${line}`;
  });
}
