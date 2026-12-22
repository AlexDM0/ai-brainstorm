import type { ChangedLine, SourceLine } from '../@types/SourceLineTypes.ts';

function toSourceLines(texts: string[]): SourceLine[] {
  return texts.map((text) => ({ text, changed: false }));
}

function hasSameContext(line: ChangedLine, other: ChangedLine | undefined): boolean {
  return other !== undefined && line.before.length === other.before.length && line.before.every((text, index) => text === other.before[index]);
}

export const SourceLineUtil = { toSourceLines, hasSameContext } as const;
