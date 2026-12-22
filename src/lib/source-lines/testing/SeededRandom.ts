/** A linear congruential generator: each state is the previous one times the multiplier plus the increment, modulo the range. */
const MULTIPLIER = 1664525;
const INCREMENT = 1013904223;
const STATE_RANGE = 2 ** 32;

/** For the specs: the same numbers on each run, so that a failing round comes back. Gives integers below `limit`. */
export function createSeededRandom(seed: number): (limit: number) => number {
  let state = seed;

  return (limit) => {
    state = (Math.imul(state, MULTIPLIER) + INCREMENT) >>> 0;

    return Math.floor((state / STATE_RANGE) * limit);
  };
}
