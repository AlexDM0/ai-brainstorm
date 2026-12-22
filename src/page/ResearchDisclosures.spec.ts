import { describe, expect, test } from 'bun:test';
import { ResearchDisclosures } from './ResearchDisclosures.ts';

/** Every change of the board builds the cards again, and research that folds shut takes the text away while User reads it. */

describe('ResearchDisclosures', () => {
  test('starts as the view shows it, and then stays as User left it', () => {
    const disclosures = new ResearchDisclosures();

    expect([disclosures.isOpen('R1', false), disclosures.isOpen('R1', true)]).toEqual([false, true]);
    disclosures.setOpen('R1', true);
    disclosures.setOpen('R2', false);

    expect([disclosures.isOpen('R1', false), disclosures.isOpen('R2', true), disclosures.isOpen('R3', false)]).toEqual([true, false, false]);
  });

  test('starts over once it is told to forget', () => {
    const disclosures = new ResearchDisclosures();
    disclosures.setOpen('R1', false);
    disclosures.forget();

    expect(disclosures.isOpen('R1', true)).toBe(true);
  });
});
