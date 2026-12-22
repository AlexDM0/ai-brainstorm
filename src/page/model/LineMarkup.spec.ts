import { describe, expect, test } from 'bun:test';
import type { Sketch } from '../../shared/board.ts';
import { lineMarkup } from './LineMarkup.ts';
import { markedLines } from './MarkedLines.ts';
import { sketchReadings } from './SketchReadings.ts';

/** The buttons beside a line are how User acts on it, so the cases are which appear, with what data, and that names stay text. */

function sketchNamed(name: string, source: string): Sketch {
  return { id: name.toLowerCase(), name, codeName: name.replace(/\W/g, ''), source, changes: [], revision: 1, acceptedEditIds: [] };
}

function markupOf(field: string, others: Sketch[] = []): string {
  const readings = sketchReadings([sketchNamed('Open', `interface Score {\n  ${field}\n}`), ...others]);
  const line = readings[0] ? markedLines(readings[0], readings)[1] : undefined;

  if (!line) throw new Error('The line was not read');

  return lineMarkup(line);
}

const buttonsOf = (markup: string) => [...markup.matchAll(/<button type="button" class="button small" ([^>]*)>([^<]*)<\/button>/g)].map(([, attributes, label]) => `${label} | ${attributes}`);

const lessonSketch = (name: string) => sketchNamed(name, 'interface Lesson {\n}');

describe('lineMarkup', () => {
  test('offers nothing beside a line that reads well or is only open', () => {
    expect(markupOf('size: number')).not.toContain('line-note');
    expect(buttonsOf(markupOf('size: ?'))).toEqual([]);
  });

  test('offers to model a sentence', () => {
    expect(buttonsOf(markupOf('every score belongs to one run'))).toEqual(['Model this | data-action="modelLine"']);
  });

  test('offers the fix of an error', () => {
    expect(buttonsOf(markupOf('size number'))).toEqual(['Add : | data-action="applyFix" data-fix="0"']);
  });

  test('offers every sketch to choose from', () => {
    expect(buttonsOf(markupOf('lesson: Lesson', ['Loop', 'Log', 'Diary'].map(lessonSketch)))).toEqual([
      'Loop | data-action="applyFix" data-fix="0"',
      'Log | data-action="applyFix" data-fix="1"',
      'Diary | data-action="applyFix" data-fix="2"',
    ]);
  });

  test('opens the model a reference leads to', () => {
    expect(buttonsOf(markupOf('lesson: Loop.Lesson', [lessonSketch('Loop')]))).toEqual(['Open | data-action="openReference" data-sketch="loop" data-model="Lesson"']);
  });

  test('shows the name of a sketch as text, in the note and in its data', () => {
    const markup = markupOf('lesson: Loop.Lesson', [{ ...lessonSketch('Loop'), id: '"><i>', name: '<b onclick="x">Loop</b>' }]);
    expect(markup).not.toMatch(/<b |<i>/);
    expect(markup).toContain('From &#60;b onclick=&#34;x&#34;&#62;Loop');
    expect(markup).toContain('data-sketch="&#34;&#62;&#60;i&#62;"');
  });
});
