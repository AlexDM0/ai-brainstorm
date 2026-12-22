import { describe, expect, test } from 'bun:test';
import { exampleBoard, exampleIdea, exampleResearch } from './explore/testing/ExampleBoard.ts';
import { researchCardMarkup } from './ResearchCard.ts';
import { HOSTILE_AUTHOR, HOSTILE_TEXT, hostileTextIsLive } from './testing/HostileText.ts';

/** Research brings in text and addresses from other people's pages: none of it may run. */

const cardMarkup = (fields: Parameters<typeof exampleResearch>[1]) => researchCardMarkup(exampleResearch('R1', fields), exampleBoard({}));

describe('researchCardMarkup', () => {
  test('shows raw HTML in the findings as text', () => {
    expect(hostileTextIsLive(cardMarkup({ body: `Found: <img src=x onerror=alert(1)>` }))).toBe(false);
  });

  test('links a source on the web', () => {
    expect(cardMarkup({ sources: [{ title: 'Spec', url: 'https://example.org/a' }] })).toMatch(/<a href="https:\/\/example\.org\/a" target="_blank" rel="noreferrer"[^>]*>Spec<\/a>/);
  });

  test('gives "Full research" and every source link of two cards a focus key of its own', () => {
    const sources = [{ title: 'Spec', url: 'https://example.org/a' }, { title: 'Again', url: 'https://example.org/a' }, { title: 'Other', url: 'https://example.org/b' }];
    const markup = ['R1', 'R2'].map((id) => researchCardMarkup(exampleResearch(id, { sources }), exampleBoard({}))).join('');
    const focusKeys = [...markup.matchAll(/data-focus-key="([^"]*)"/g)].map(([, focusKey]) => focusKey);

    expect(focusKeys).toHaveLength(8);
    expect(new Set(focusKeys).size).toBe(8);
  });

  test('escapes the number and the address in a focus key', () => {
    const research = exampleResearch(HOSTILE_TEXT, { sources: [{ title: 'Spec', url: `https://example.org/${HOSTILE_TEXT}` }] });
    const markup = researchCardMarkup(research, exampleBoard({}));

    expect(markup.match(/data-focus-key=/g)).toHaveLength(2);
    expect(hostileTextIsLive(markup)).toBe(false);
  });

  test('shows a source with a script for an address by its title only', () => {
    expect(cardMarkup({ sources: [{ title: 'Spec', url: 'javascript:alert(1)' }] })).toContain('<ul class="research-sources"><li>Spec</li></ul>');
  });

  test('escapes the number and the author of an idea', () => {
    const idea = exampleIdea('idea', { author: HOSTILE_AUTHOR });

    expect(hostileTextIsLive(researchCardMarkup(exampleResearch(HOSTILE_TEXT, { ideaIds: ['idea'] }), exampleBoard({ ideas: [idea] })))).toBe(false);
  });
});
