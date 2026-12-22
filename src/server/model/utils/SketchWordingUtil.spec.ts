import { expect, test } from 'bun:test';
import { SketchWordingUtil } from './SketchWordingUtil.ts';

/** The sentences that carry a contract: the watcher line Claude acts on, and the refusals that tell how to recover. */

test('a request about a sketch fits on one line and names the change, the sketch and the model', () => {
  const sentence = SketchWordingUtil.eventSentence({
    kind: 'changeAsked', change: 'M3', sketchId: 'learning-loop', name: 'Learning loop', about: 'Lesson', said: 'A lesson\nhas a body',
  });

  expect(sentence).toBe('said M3 about the sketch "Learning loop" (sketch id learning-loop), with the model Lesson selected: "A lesson has a body"');
});

test('an undo tells which models stay', () => {
  const sentenceWith = (...modelsThatStay: string[]) => SketchWordingUtil.eventSentence({ kind: 'changeUndone', change: 'M3', name: 'Loop', modelsThatStay });

  expect(sentenceWith()).toBe('undid M3 in the sketch "Loop"');
  expect(sentenceWith('Note')).toBe('undid M3 in the sketch "Loop"; Note stays, since it changed after M3');
  expect(sentenceWith('Note', 'Stage')).toBe('undid M3 in the sketch "Loop"; Note, Stage stay, since they changed after M3');
});

test('a stale revision is answered with the current one and the way out', () => {
  const sentence = SketchWordingUtil.refusalSentence({ reason: 'revisionStale', name: 'Learning loop', basedOn: 4, revision: 6 });

  expect(sentence).toBe('The sketch "Learning loop" is at revision 6, newer than basedOn 4: read it again and send the change on top of that');
});

test('a replaced edit is answered with what took its place and the way out', () => {
  const sentence = SketchWordingUtil.refusalSentence({ reason: 'editReplaced', name: 'Learning loop' });

  expect(sentence).toBe('A later edit of the sketch "Learning loop" landed already and took the place of this one: read it again');
});
