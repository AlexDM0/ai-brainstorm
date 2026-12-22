import type { SketchChange } from '../../shared/board.ts';
import { authorDot, escapeHtml, icon } from '../markup.ts';
import type { Difference } from './ChangeDifferences.ts';
import { ModelWording } from './ModelWording.ts';

function answerButtons(change: SketchChange): string {
  const changeId = escapeHtml(change.id);

  return `<div class="change-answers"><button type="button" class="button small" data-action="keepChange" data-change="${changeId}" data-focus-key="keep ${changeId}">Keep</button><button type="button" class="button small" data-action="undoChange" data-change="${changeId}" data-focus-key="undo ${changeId}">Undo</button></div>`;
}

function resultMarkup(change: SketchChange): string {
  const spinner = change.state === 'waiting' ? '<span class="spinner small" aria-hidden="true"></span>' : '';

  return `<p class="change-result">${spinner}${escapeHtml(ModelWording.changeResult(change))}</p>`;
}

function differenceMarkup(difference: Difference): string {
  const text = escapeHtml(ModelWording.difference(difference));

  return difference.kind === 'removed'
    ? `<li><span aria-label="Removed">−</span><del>${text}</del></li>`
    : `<li><span aria-label="Added">+</span><span>${text}</span></li>`;
}

/** A change in the Changes panel: what User said, what Claude made of it and how it stands. */
export function changeEntryMarkup(change: SketchChange, differences: Difference[]): string {
  return `<li class="change-entry">
    ${change.said === null ? '' : `<div class="change-part">${authorDot('owner')}<p class="change-said">${escapeHtml(change.said)}</p></div>`}
    <div class="change-part">${authorDot('claude')}<div class="change-answer">
      ${resultMarkup(change)}
      ${differences.length > 0 ? `<ul class="change-differences">${differences.map(differenceMarkup).join('')}</ul>` : ''}
      ${change.state === 'kept' ? `<p class="change-kept">${icon('check', 13, 2.2)}Kept</p>` : ''}
      ${change.state === 'proposed' ? answerButtons(change) : ''}
    </div></div>
  </li>`;
}

/** The same change on one line, above the field under the map. */
export function changeLineMarkup(change: SketchChange): string {
  return `<div class="change-line">${authorDot('claude')}${resultMarkup(change)}${change.state === 'proposed' ? answerButtons(change) : ''}</div>`;
}
