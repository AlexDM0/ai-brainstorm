import { beforeEach, describe, expect, test } from 'bun:test';
import { Drafts } from './Drafts.ts';

/** What User typed exists nowhere else, so only an answer of the server that it took the text may remove it. */

describe('Drafts', () => {
  let drafts: Drafts;

  beforeEach(() => {
    drafts = new Drafts();
    drafts.set('choice', 'B');
    drafts.set('remark', 'but smaller');
  });

  const kept = () => [drafts.get('choice'), drafts.get('remark')];

  test('keeps a draft while it is being sent, and lets go once it is taken', async () => {
    const { promise, resolve } = Promise.withResolvers<boolean>();
    const sending = drafts.sendAndRelease(['choice', 'remark'], () => promise);

    expect(kept()).toEqual(['B', 'but smaller']);
    expect(drafts.isSending('remark')).toBe(true);
    resolve(true);
    await sending;

    expect(kept()).toEqual([undefined, undefined]);
    expect(drafts.isSending('remark')).toBe(false);
  });

  test('keeps every draft when the server did not take them, ready to send again', async () => {
    await drafts.sendAndRelease(['choice', 'remark'], async () => false);

    expect(kept()).toEqual(['B', 'but smaller']);
    expect(drafts.isSending('remark')).toBe(false);
  });

  test('keeps what User typed on while the rest was on its way', async () => {
    const { promise, resolve } = Promise.withResolvers<boolean>();
    const sending = drafts.sendAndRelease(['choice', 'remark'], () => promise);
    drafts.set('remark', 'but smaller, and later');
    resolve(true);
    await sending;

    expect(kept()).toEqual([undefined, 'but smaller, and later']);
  });

  test('sends nothing twice at the same time', async () => {
    const { promise, resolve } = Promise.withResolvers<boolean>();
    let requestCount = 0;

    const send = () => {
      requestCount += 1;

      return promise;
    };

    const sending = drafts.sendAndRelease(['remark'], send);
    await drafts.sendAndRelease(['remark'], send);
    resolve(true);
    await sending;

    expect(requestCount).toBe(1);
  });
});
