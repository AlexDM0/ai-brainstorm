const FALLBACK_SLUG = 'idea';

function slugOf(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || FALLBACK_SLUG;
}

function freeIdentifier(base: string, takenIdentifiers: string[]): string {
  const taken = new Set(takenIdentifiers);

  if (!taken.has(base)) return base;
  let suffix = 2;

  while (taken.has(`${base}-${suffix}`)) suffix += 1;

  return `${base}-${suffix}`;
}

/** Makes readable ids for ideas and clusters from their labels. */
export const IdentifierUtil = { slugOf, freeIdentifier } as const;
