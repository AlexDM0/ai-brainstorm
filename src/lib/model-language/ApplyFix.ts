import type { Fix } from './@types/ModelLanguageTypes.ts';

export function applyFix(source: string, { edit }: Fix): string {
  if ('append' in edit) return source.trimEnd() + edit.append;
  const lines = source.split('\n');
  const line = lines[edit.line];

  if (line === undefined) return source;
  lines[edit.line] = line.slice(0, edit.start) + edit.text + line.slice(edit.end ?? line.length);

  return lines.join('\n');
}
