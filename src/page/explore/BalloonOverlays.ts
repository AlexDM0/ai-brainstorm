import { type Idea, placeTitles } from '../../shared/board.ts';
import { authorDot, escapeHtml, htmlElement, icon, keyCap, partOf } from '../markup.ts';
import type { PendingCut } from './Interaction.ts';

/** What the page lays over the graph about one balloon, or about the two that are selected. */

export function keyHint(keys: string[]): HTMLElement {
  return htmlElement(`<div class="key-hint">${keys.map(keyCap).join('')}</div>`);
}

export function proposedCutPopover(reason: string, onAnswer: (accepts: boolean) => void): HTMLElement {
  const element = htmlElement(`<div class="popover compact" role="dialog">
    <div class="claude-heading">${authorDot('claude')}Claude proposes cutting this</div>
    <p class="body-text">${escapeHtml(reason)}</p>
    <div class="actions"><button type="button" class="button" data-answer="cut">Cut ${keyCap('D')}</button><button type="button" class="button" data-answer="keep">Keep ${keyCap('V')}</button></div>
  </div>`);

  partOf(element, '[data-answer="cut"]').addEventListener('click', () => onAnswer(true));
  partOf(element, '[data-answer="keep"]').addEventListener('click', () => onAnswer(false));

  return element;
}

interface CutNoticeOptions {
  idea:       Idea;
  to:         PendingCut['to'];
  dependents: Idea[];
  onKeep(): void;
  onCut(): void;
}

export function cutNotice({ idea, to, dependents, onKeep, onCut }: CutNoticeOptions): HTMLElement {
  const objection = idea.cutObjection
    ? `<section class="claude-callout"><div class="claude-heading">${authorDot('claude')}Claude</div><p>${escapeHtml(idea.cutObjection)}</p></section>`
    : '';

  const focusKey = (answer: string) => escapeHtml(`${answer} ${to} ${idea.id}`);

  const element = htmlElement(`<div class="popover" role="dialog">
    <h3>${escapeHtml(idea.label)} ${escapeHtml(placeTitles[to].toLowerCase())}?</h3>
    <p>${dependentsSentence(dependents)}</p>
    ${objection}
    <div class="actions"><button type="button" class="button" data-answer="keep" data-focus-key="${focusKey('keep')}">Keep</button><button type="button" class="button" data-answer="cut" data-focus-key="${focusKey('cut')}">Cut anyway</button></div>
  </div>`);

  partOf(element, '[data-answer="keep"]').addEventListener('click', onKeep);
  partOf(element, '[data-answer="cut"]').addEventListener('click', onCut);

  return element;
}

/** As markup. The last of them can go while the question is open. */
export function dependentsSentence(dependents: Idea[]): string {
  if (dependents.length === 0) return 'No ideas build on this any more.';

  return `${dependents.length} ${dependents.length === 1 ? 'idea builds' : 'ideas build'} on this: ${dependents.map(({ label }) => escapeHtml(label)).join(', ')}.`;
}

export function mergeButton(keep: Idea, absorb: Idea, onMerge: () => void): HTMLElement {
  const button = htmlElement(
    `<button type="button" class="button merge-bar">${icon('merge', 14)}Merge into ${escapeHtml(keep.label)} ${keyCap('G')}</button>`,
  );

  button.title = `${absorb.label} joins ${keep.label}, keeping both links`;
  button.addEventListener('click', onMerge);

  return button;
}
