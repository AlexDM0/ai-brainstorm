import { describe, expect, test } from 'bun:test';
import { parseSketch } from '../../lib/model-language/ModelLanguageInterface.ts';
import { changedLines } from '../../lib/source-lines/SourceLinesInterface.ts';
import { changeDifferences } from './ChangeDifferences.ts';
import { ModelWording } from './ModelWording.ts';

/**
 * The board records bare lines; User reads fields of models. The cases that matter are a field moving between two models,
 * a whole model, and a line whose model can only be found through the source.
 */

function differencesOf(before: string, after: string): string[] {
  const change = { id: 'M1', said: null, about: null, state: 'proposed', result: 'Changes it', ...changedLines(before, after) } as const;

  return changeDifferences(change, after, parseSketch(after)).map((difference) => `${difference.kind} ${ModelWording.difference(difference)}`);
}

const run = (fields: string[]) => ['interface Run {', ...fields.map((field) => `  ${field}`), '}'].join('\n');
const stage = (fields: string[]) => run(fields).replace('Run', 'Stage');

describe('changeDifferences', () => {
  test('names the model on both sides of a field that moves', () => {
    const before = `${run(['id: string', 'minutes: number'])}\n\n${stage(['name: string'])}`;
    const after = `${run(['id: string'])}\n\n${stage(['name: string', 'minutes: number'])}`;
    expect(differencesOf(before, after)).toEqual(['removed Run.minutes: number', 'added Stage.minutes: number']);
  });

  test('tells a whole new model in one line', () => {
    const before = run(['id: string']);
    expect(differencesOf(before, `${before}\n\n${stage(['name: string', 'minutes: number'])}`)).toEqual(['added Stage · 2 fields']);
  });

  test('finds the model of a field far below its first line', () => {
    const fields = Array.from({ length: 30 }, (_, index) => `field${index}: string`);
    expect(differencesOf(run(fields), run([...fields, 'last: number']))).toEqual(['added Run.last: number']);
  });

  test('leaves out blank lines and closing braces', () => {
    expect(differencesOf('interface Run {\n', 'interface Run {\n}\n\n')).toEqual([]);
  });
});
