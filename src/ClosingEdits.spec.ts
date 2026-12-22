import { expect, test } from 'bun:test';
import { createSeededRandom } from './lib/source-lines/testing/SeededRandom.ts';
import { ClosingPageRound, type RoundOptions } from './testing/ClosingPageRound.ts';

/**
 * The drafts of the page against the store of the server, in random orders of typing, changes by Claude, closings and
 * deliveries. Each edit lands one time: no line twice, no deleted line back and no typed line lost.
 */

const ROUNDS_PER_CASE = 150;
const TEST_TIMEOUT_MILLISECONDS = 30_000;
const SEED = 24;

const cases: RoundOptions[] = [1, 2].flatMap((closings) =>
  (['sent', 'any'] as const).flatMap((delivery) => [true, false].map((comesBack) => ({ closings, delivery, comesBack }))));

test.each(cases)('every edit lands one time: %o', async (options) => {
  const randomBelow = createSeededRandom(SEED);

  for (let i = 0; i < ROUNDS_PER_CASE; i++) expect(await new ClosingPageRound(randomBelow, options).problem()).toBeNull();
}, TEST_TIMEOUT_MILLISECONDS);
