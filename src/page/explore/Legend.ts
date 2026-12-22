import { htmlElement, icon } from '../markup.ts';

/** What the colours, borders and lines of the graph mean; hidden until User asks for it. */
export function legend(): HTMLElement {
  const entry = (swatch: string, meaning: string) => `<li><span class="legend-swatch">${swatch}</span>${meaning}</li>`;
  const balloon = (className: string, author = '') => `<span class="legend-balloon ${className}"${author ? ` data-author="${author}"` : ''}></span>`;

  const line = (className: string) =>
    `<svg width="28" height="10" aria-hidden="true"><path class="edge ${className}" d="M 2 8 Q 14 0 25 7" />${className === 'builds-on' ? '<path class="arrow-head" d="M21,4 L27,8 L21,10 z" />' : ''}</svg>`;

  return htmlElement(`<section class="legend" aria-label="Legend" hidden>
    <ul>
      ${entry(balloon('', 'owner'), 'Your idea')}
      ${entry(balloon('', 'claude'), 'Claude’s idea')}
      ${entry(`<span class="legend-balloon pinned" data-author="claude">${icon('pin', 9, 2.4)}</span>`, 'Pinned as central')}
      ${entry(balloon('proposed-cut'), 'Claude proposes cutting')}
      ${entry(balloon('folded'), 'Folded cluster')}
      ${entry(`<span class="legend-balloon research">${icon('search', 9, 2.4)}</span>`, 'Research')}
      ${entry(line('builds-on'), 'Builds on')}
      ${entry(line('pulls-against'), 'Pulls against')}
      ${entry(line('alternative-to'), 'Alternative to')}
      ${entry(line('research-of'), 'Research about')}
    </ul>
  </section>`);
}
