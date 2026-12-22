import { beforeEach, describe, expect, test } from 'bun:test';
import { type CommentDraft, CommentDrafts } from './CommentDrafts.ts';

/** Claude rewrites the plan while User comments on it, so a comment must outlive its block, and a send that fails. */

describe('CommentDrafts', () => {
  let comments: CommentDrafts;
  let draft:    CommentDraft;

  beforeEach(() => {
    comments = new CommentDrafts();
    draft = comments.open(1, 'Costs');
    draft.text = 'Too high';
  });

  const placesAmong = (...excerpts: string[]) => comments.placedAmong(excerpts).map(({ draft: { text }, blockIndex }) => ({ text, blockIndex }));

  test('stays on its block, also when the plan grows above it', () => {
    expect(placesAmong('Goal', 'Costs')).toEqual([{ text: 'Too high', blockIndex: 1 }]);
    expect(placesAmong('Goal', 'Scope', 'Users', 'Costs')).toEqual([{ text: 'Too high', blockIndex: 3 }]);
  });

  test('takes the nearest of two blocks with the same text', () => {
    expect(placesAmong('Costs', 'Goal', 'Scope', 'Costs')).toEqual([{ text: 'Too high', blockIndex: 0 }]);
  });

  test('stays in place when its block is reworded', () => {
    expect(placesAmong('Goal', 'Lower costs', 'Scope')).toEqual([{ text: 'Too high', blockIndex: 1 }]);
  });

  test('stays through a plan that is shorter for a moment, and finds its block again', () => {
    expect(placesAmong('Goal')).toEqual([{ text: 'Too high', blockIndex: 0 }]);
    expect(placesAmong()).toEqual([{ text: 'Too high', blockIndex: 0 }]);
    expect(placesAmong('Goal', 'Costs')).toEqual([{ text: 'Too high', blockIndex: 1 }]);
  });

  test('goes on with the text when User opens the same block again', () => {
    expect(comments.open(1, 'Costs').text).toBe('Too high');
  });

  test('closes an empty comment when another opens, and keeps one with text', () => {
    comments.open(0, 'Goal');
    comments.open(2, 'Scope');

    expect(placesAmong('Goal', 'Costs', 'Scope')).toEqual([{ text: 'Too high', blockIndex: 1 }, { text: '', blockIndex: 2 }]);
  });

  test('is away while it is being sent, and gone once it is taken', async () => {
    const { promise, resolve } = Promise.withResolvers<boolean>();
    const sending = comments.sendAndClose(draft, () => promise);

    expect(placesAmong('Goal', 'Costs')).toEqual([]);
    resolve(true);
    await sending;

    expect(placesAmong('Goal', 'Costs')).toEqual([]);
  });

  test('is back with its text when sending fails, also beside a comment opened since', async () => {
    const { promise, resolve } = Promise.withResolvers<boolean>();
    const sending = comments.sendAndClose(draft, () => promise);
    comments.open(0, 'Goal');
    resolve(false);
    await sending;

    expect(placesAmong('Goal', 'Costs')).toEqual([{ text: 'Too high', blockIndex: 1 }, { text: '', blockIndex: 0 }]);
  });
});
