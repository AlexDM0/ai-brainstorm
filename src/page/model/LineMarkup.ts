import { escapeHtml } from '../markup.ts';
import { codeMarkup } from './CodeMarkup.ts';
import type { LineNote, MarkedLine } from './MarkedLines.ts';
import { ModelWording } from './ModelWording.ts';

const SHOWN_FIXES = 2;

function toneOf(note: LineNote): string {
  if (note.kind === 'issue') return note.issue.level;

  return note.kind === 'said' || note.kind === 'proposed' ? note.kind : 'plain';
}

function noteButtons(note: LineNote): string {
  const button = (attributes: string, label: string) => `<button type="button" class="button small" ${attributes}>${escapeHtml(label)}</button>`;

  switch (note.kind) {
    case 'said': return button('data-action="modelLine"', 'Model this');
    case 'issue': return note.issue.fixes.slice(0, SHOWN_FIXES).map((fix, index) => button(`data-action="applyFix" data-fix="${index}"`, ModelWording.fix(fix, note.issue.reason))).join('');
    case 'from': return button(`data-action="openReference" data-sketch="${escapeHtml(note.home.id)}" data-model="${escapeHtml(note.modelName)}"`, 'Open');
    default: return '';
  }
}

/** A line of the editor: its code in colour, and beside it the one thing worth telling with what can be done about it. */
export function lineMarkup({ tokens, author, note }: MarkedLine): string {
  const wording = note ? escapeHtml(ModelWording.lineNote(note)) : '';

  return `<div class="code-line"${author ? ` data-author="${author}"` : ''}><span class="code-text" aria-hidden="true">${codeMarkup(tokens)}</span>${note ? `<span class="line-note" data-tone="${toneOf(note)}"><span class="line-note-text" title="${wording}">${wording}</span>${noteButtons(note)}</span>` : ''}</div>`;
}
