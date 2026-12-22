import { describe, expect, test } from 'bun:test';
import { parseSketch, sketchCodeName } from '../../lib/model-language/ModelLanguageInterface.ts';
import { ModelWording } from './ModelWording.ts';

/**
 * The wording follows the approved design. The cases that matter are the ones where the words depend on more than the
 * reason alone: a model found in one or in several sketches, one or more of a thing, and the note as User reads it.
 */

const sketchName = (name: string, modelNames: string[]) => ({ id: name.toLowerCase(), name, codeName: sketchCodeName(name), modelNames });

function issuesOf(line: string, elsewhere = [sketchName('Learning loop', ['Run', 'Lesson']), sketchName('Lessons as a log', ['Lesson'])]): string[] {
  return parseSketch(`interface Stage {\n  ${line}\n}`, elsewhere).issues.map((issue) => [ModelWording.issue(issue.reason), ...issue.fixes.map((fix) => ModelWording.fix(fix, issue.reason))].join(' | '));
}

describe('ModelWording', () => {
  test('words what the check finds, with its fixes, as in the design', () => {
    expect(issuesOf('reworkLoops number')).toEqual(['Missing : after reworkLoops | Add :']);
    expect(issuesOf('model: strng')).toEqual(['Unknown type strng | Use string | Add strng']);
    expect(issuesOf('outcome: "merged" | "reverted')).toEqual(['The quote is never closed']);
    expect(issuesOf('source: Person')).toEqual(['Person is not modelled yet | Add Person']);
  });

  test('names the sketches only when there is a choice between them', () => {
    expect(issuesOf('run: Run')).toEqual(['Run is in Learning loop | Use it']);
    expect(issuesOf('lesson: Lesson')).toEqual(['Which one? | Learning loop | Lessons as a log']);
  });

  test('words a reference that leads nowhere', () => {
    expect(issuesOf('lesson: LearningLoop.Lessn')).toEqual(['Lessn is not in Learning loop']);
    expect(issuesOf('lesson: Loop.Lesson')).toEqual(['No sketch called Loop']);
  });

  test('counts one and more', () => {
    expect(ModelWording.count(1, 'field')).toBe('1 field');
    expect(ModelWording.count(0, 'field')).toBe('0 fields');
    expect(ModelWording.openPointSummary(1, false)).toBe('1 open point becomes a decision');
    expect(ModelWording.openPointSummary(2, false)).toBe('2 open points become decisions');
    expect(ModelWording.openPointsTitle(['Learning loop'])).toBe('Open points in Learning loop');
    expect(ModelWording.openPointsTitle(['Learning loop', 'Weekly report'])).toBe('Open points in 2 sketches');
  });

  test('promises no decisions once deciding has started', () => {
    expect(ModelWording.openPointSummary(2, true)).toBe('2 open points');
  });
});
