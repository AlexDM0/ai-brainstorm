import { describe, expect, test } from 'bun:test';
import { parseSketch } from '../../lib/model-language/ModelLanguageInterface.ts';
import { changedLines } from '../../lib/source-lines/SourceLinesInterface.ts';
import type { SketchChange } from '../../shared/board.ts';
import { changeDifferences } from './ChangeDifferences.ts';
import { ModelWording } from './ModelWording.ts';

/**
 * The board records bare lines; User reads fields of models. The cases that matter are a field moving between two models,
 * a whole model, more than one field or model on a line, and a line whose model can only be found through the source.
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

  test('counts the fields of whole models of any shape', () => {
    const after = `type Outcome = "a" | "b"\n\ninterface Page { size: number; title: string }\n\n${run(['source: {', '  kind: string', '}', 'id: string'])}\n\nenum Color {\n  Red, Green, Blue\n}`;

    expect(differencesOf('', after)).toEqual(['added Outcome · 0 fields', 'added Page · 2 fields', 'added Run · 2 fields', 'added Color · 3 fields']);
    expect(differencesOf(after, '')).toEqual(['removed Outcome · 0 fields', 'removed Page · 2 fields', 'removed Run · 2 fields', 'removed Color · 3 fields']);
  });

  test('keeps a field below a new one-line type out of that type', () => {
    expect(differencesOf(run(['id: string']), `type Outcome = "a"\n${run(['id: string', 'last: number'])}`)).toEqual(['added Outcome · 0 fields', 'added Run.last: number']);
  });

  test('tells the fields of a nested object by their path', () => {
    const before = run(['source: {', '  kind: string', '}']);

    expect(differencesOf(before, run(['source: {', '  kind: string', '  age: number', '}', 'last: number']))).toEqual(['added Run.source.age: number', 'added Run.last: number']);
    expect(differencesOf(run([]), run(['source: {', '  kind: string', '}[]']))).toEqual(['added Run.source: { … }[]', 'added Run.source.kind: string']);
  });

  test('tells the fields whose line stays while the object around them is replaced', () => {
    expect(differencesOf(run(['source: {', '  kind: string', '  name: string', '}']), run(['origin: {', '  name: string', '  link: string', '}']))).toEqual([
      'removed Run.source: { … }', 'removed Run.source.kind: string', 'removed Run.source.name: string',
      'added Run.origin: { … }', 'added Run.origin.name: string', 'added Run.origin.link: string',
    ]);
  });

  test('tells the field that went, not its equal in another object', () => {
    const before = run(['first: {', '  second: {', '    id: string', '  }', '  name: string', '}', 'third: {', '  fourth: {', '    name: string', '  }', '  name: string', '}']);

    expect(differencesOf(before, run(['first: {', '  second: {', '    id: string', '    name: string', '  }', '  name: string', '}']))).toEqual([
      'removed Run.third: { … }', 'removed Run.third.fourth: { … }', 'removed Run.third.fourth.name: string', 'removed Run.third.name: string', 'added Run.first.second.name: string',
    ]);
  });

  test('tells only the fields that differ on a line with more', () => {
    expect(differencesOf('interface Run { id: string }', 'interface Run { id: string; minutes: number }')).toEqual(['added Run.minutes: number']);
    expect(differencesOf('interface Run { id: string } interface Stage { a: Run }', 'interface Run {} interface Stage { a: Run; b: string }')).toEqual(['removed Run.id: string', 'added Stage.b: string']);
    expect(differencesOf('enum Color {\n  Red, Green, Blue\n}', 'enum Color {\n  Red, Green, Black\n}')).toEqual(['removed Color.Blue', 'added Color.Black']);
  });

  test('tells a first line that changed apart from the fields that stay', () => {
    expect(differencesOf(run(['id: string', 'name: string']), run(['id: string', 'name: string', 'last: number']).replace('Run', 'Lap'))).toEqual(['removed interface Run', 'added interface Lap', 'added Lap.last: number']);
    expect(differencesOf('type Outcome = "a"', 'type Outcome = "a" | "b"')).toEqual(['removed type Outcome = "a"', 'added type Outcome = "a" | "b"']);
  });

  test('tells a sentence and a comment as they are, and a changed comment with its field', () => {
    expect(differencesOf(run(['keepFor: ? // days']), run(['keepFor: ? // weeks', 'a run has a cost']))).toEqual(['removed Run.keepFor: ? // days', 'added Run.keepFor: ? // weeks', 'added Run.a run has a cost']);
    expect(differencesOf(run([]), `${run([])}\n// what is left`)).toEqual(['added // what is left']);
  });

  test('finds the model through the source when the lines above a field do not reach it', () => {
    const after = run(['id: string', 'name: string', 'last: number']);
    const change: SketchChange = { id: 'M1', said: null, about: null, state: 'proposed', result: 'Changes it', added: [{ text: '  last: number', before: ['  name: string'] }], removed: [] };

    expect(changeDifferences(change, after, parseSketch(after))).toMatchObject([{ modelName: 'Run', text: 'last: number' }]);
  });
});
