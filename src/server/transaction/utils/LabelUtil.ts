import type { Reference } from '../../../shared/board.ts';

function isSameLabel(first: string, second: string): boolean {
  return first.trim().toLowerCase() === second.trim().toLowerCase();
}

/** An id wins from a label that reads the same. */
function findByReference<Item extends { id: string; label: string }>(items: Item[], reference: Reference): Item | undefined {
  const text = String(reference ?? '');

  return items.find((item) => item.id === text) ?? items.find((item) => isSameLabel(item.label, text));
}

/** Compares labels the way a person reads them, and finds what a request names by id or label. */
export const LabelUtil = { isSameLabel, findByReference } as const;
