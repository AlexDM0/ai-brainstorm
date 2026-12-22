import {
  type Action,
  type Board,
  type Decision,
  type DecisionOption,
  decisionKindTitles,
  decisionProgress,
} from '../shared/board.ts';
import type { Drafts } from './Drafts.ts';
import { renderAroundFocus } from './FieldFocus.ts';
import { focusedDecision } from './FocusedDecision.ts';
import { goToPlan } from './GoToPlan.ts';
import { illustrationContent } from './IllustrationContent.ts';
import { authorDot, escapeHtml, htmlElement, icon, keyCap, partOf } from './markup.ts';
import type { PhaseContext } from './PhaseContext.ts';
import { researchCard } from './ResearchCard.ts';

const handledStates = new Set(['decided', 'dropped']);

const stateMarks: Record<Decision['state'], { label: string; className: string }> = {
  proposed: { label: 'Proposed', className: 'proposed' },
  open:     { label: 'Open', className: 'open' },
  answered: { label: 'Answered', className: 'answered' },
  waiting:  { label: 'Checking a fact', className: 'waiting' },
  toCheck:  { label: 'To check again', className: 'to-check' },
  decided:  { label: 'Decided', className: 'decided' },
  dropped:  { label: 'Dropped', className: 'dropped' },
  parked:   { label: 'Parked', className: 'parked' },
};

export function renderDecide(container: HTMLElement, context: PhaseContext): void {
  const { decisionsStarted, decisions } = context.board;
  const hasPointsToDecide = decisionsStarted && decisions.length > 0;

  renderAroundFocus(container, () => container.replaceChildren(hasPointsToDecide ? buildDeciding(context) : buildUndecided(context)));
}

/** None when the point in view is settled, or when no point is in view. */
export function otherAnswerField(container: HTMLElement): HTMLTextAreaElement | null {
  return container.querySelector<HTMLTextAreaElement>('.other-answer textarea');
}

// ——— Before deciding starts, or once every point was removed ———

function buildUndecided(context: PhaseContext): HTMLElement {
  const card = htmlElement(undecidedMarkup(context.board));

  card.querySelector('[data-action="start"]')?.addEventListener('click', () => context.act([{ type: 'startDeciding' }]));

  return card;
}

/** Claude can add decisions before it sends the list. While it drafts that list deciding cannot start, or the board would refuse the list. */
export function undecidedMarkup({ decisions, decisionListRequested }: Board): string {
  const drafting = decisionListRequested
    ? '<p class="drafting" role="status"><span class="spinner" aria-hidden="true"></span><span>Claude is drafting the decisions.</span></p>'
    : '';

  if (decisions.length === 0) return `<section class="phase-card">${drafting || '<p class="phase-empty">No decisions yet.</p>'}</section>`;

  return `<section class="phase-card undecided">
    ${drafting || '<h2 class="phase-title">Deciding has not started yet</h2>'}
    <ul>${decisions.map((decision) => `<li><span class="decision-number">${escapeHtml(decision.id)}</span> ${escapeHtml(decision.title)}</li>`).join('')}</ul>
    ${drafting ? '' : '<footer class="phase-footer"><button type="button" class="button primary" data-action="start" data-focus-key="startDeciding">Start deciding</button></footer>'}
  </section>`;
}

// ——— Deciding ———

function buildDeciding(context: PhaseContext): HTMLElement {
  const { board } = context;
  const progress = decisionProgress(board.decisions);

  const layout = htmlElement(`<div class="deciding">
    <nav class="decision-list" aria-label="Decisions">
      <h2 class="decision-list-title">Decisions <span class="count-text">${progress.handled} / ${progress.raised}</span></h2>
      <ul></ul>
      <button type="button" class="text-button back-to-explore" data-focus-key="backToExplore">${icon('chevronRight', 12)}Back to exploring</button>
    </nav>
    <div class="decision-main"></div>
  </div>`);

  const list = layout.querySelector('ul')!;

  for (const decision of board.decisions) {
    const row = htmlElement(decisionRowMarkup(decision));

    row.firstElementChild!.classList.toggle('focused', decision.id === board.focusDecisionId);
    // The highlight moves at once; the server hears of it after, so a slow or restarting server cannot leave it stuck.
    row.querySelector('button')!.addEventListener('click', () => {
      context.board.focusDecisionId = decision.id;
      context.rerender();
      context.act([{ type: 'focusDecision', decision: decision.id }]);
    });
    list.append(row);
  }

  layout.querySelector('.back-to-explore')!.addEventListener('click', () => context.act([{ type: 'setPhase', phase: 'explore' }]));

  const main = layout.querySelector('.decision-main')!;
  const stillOpen = board.decisions.filter((decision) => !handledStates.has(decision.state) && decision.state !== 'parked');

  if (stillOpen.length === 0 && board.decisions.length > 0) main.append(buildAllHandled(context));
  const decision = focusedDecision(board);

  if (decision) main.append(decision.id === 'A' ? buildAssumptionsCard(context, decision) : buildDecisionCard(context, decision));
  else if (stillOpen.length > 0) main.append(htmlElement(`<p class="phase-empty">Pick a decision on the left.</p>`));

  return layout;
}

export function decisionRowMarkup(decision: Decision): string {
  const mark = stateMarks[decision.state];

  return `<li><button type="button" class="decision-row state-${mark.className}" data-focus-key="decision ${escapeHtml(decision.id)}">
    <span class="decision-number">${escapeHtml(decision.id)}</span>
    <span class="decision-row-title">${escapeHtml(decision.title)}</span>
    <span class="state-mark" title="${escapeHtml(pendingNote(decision) || mark.label)}">${pendingNote(decision) ? '<span class="spinner small" aria-hidden="true"></span>' : stateIcon(decision.state)}</span>
  </button></li>`;
}

function buildAllHandled(context: PhaseContext): HTMLElement {
  const parked = context.board.decisions.filter((decision) => decision.state === 'parked');

  const banner = htmlElement(`<section class="phase-card all-handled">
    <h2 class="phase-title">Every point handled</h2>
    ${parked.length ? `<p>Parked, carried into the plan as open points: ${parked.map((decision) => `${escapeHtml(decision.id)} ${escapeHtml(decision.title)}`).join('; ')}.</p>` : ''}
    <footer class="phase-footer"><button type="button" class="button primary" data-focus-key="goToPlan">Go to Plan</button></footer>
  </section>`);

  const button = banner.querySelector('button')!;

  button.addEventListener('click', () => {
    // A second click can come before the board tells that the plan was asked for.
    button.disabled = true;
    context.act([goToPlan(context.board)]);
  });

  return banner;
}

export function decisionCardMarkup(board: Board, decision: Decision): string {
  const dependents = board.decisions.filter((candidate) => candidate.dependsOn.includes(decision.id));
  const mark = stateMarks[decision.state];
  const section = (title: string, body: string) => (body ? `<section class="card-section"><h3>${title}</h3>${body}</section>` : '');
  const paragraph = (text: string) => (text ? `<p>${escapeHtml(text)}</p>` : '');

  const facts = decision.facts.length
    ? `<ul class="fact-list">${decision.facts
        .map((fact) => `<li class="${fact.verified ? 'verified' : 'unverified'}"><span class="fact-mark">${fact.verified ? icon('check', 12, 2.6) : '?'}</span><span>${escapeHtml(fact.text)}${fact.source ? ` <span class="muted">· ${escapeHtml(fact.source)}</span>` : ''}${fact.verified ? '' : ' <em>unverified</em>'}</span></li>`)
        .join('')}</ul>`
    : '';

  const builtOn = [decision.buildsOn ? escapeHtml(decision.buildsOn) : '', ...decision.dependsOn.map((identifier) => decisionReference(board, identifier))].filter(Boolean);

  return `<article class="phase-card decision-card">
    <header class="decision-header">
      <span class="decision-number">${escapeHtml(decision.id)}</span>
      <span class="kind-chip">${decisionKindTitles[decision.kind]}</span>
      <span class="state-pill state-${mark.className}">${mark.label}</span>
    </header>
    <h2 class="phase-title">${escapeHtml(decision.title)}</h2>
    ${pendingNote(decision) ? `<div class="waiting-banner pending" role="status"><span class="spinner small" aria-hidden="true"></span><span>${escapeHtml(pendingNote(decision))}</span></div>` : ''}
    ${decision.waitingOn ? `<div class="waiting-banner">${icon('search', 14)}<span>Checking: ${escapeHtml(decision.waitingOn)}</span></div>` : ''}
    ${decision.state === 'toCheck' ? `<div class="waiting-banner to-check">Something this rested on was reopened; it needs another look.</div>` : ''}
    ${section('Why it matters', paragraph(decision.whyItMatters))}
    ${decision.illustration ? `<section class="card-section"><h3>What it looks like</h3><div class="illustration"></div></section>` : ''}
    ${section('What it builds on', builtOn.length ? `<p>${builtOn.join(' · ')}</p>` : '')}
    ${section('What depends on it', dependents.length ? `<p>${dependents.map((dependent) => decisionReference(board, dependent.id)).join(' · ')}</p>` : '')}
    ${section('Facts checked', facts)}
    ${decision.options.length ? `<section class="card-section"><h3 class="options-heading">Options<span class="icon-legend">👍 strongest case for · ⚔️ hardest case against · → what it leads to · 🔄 what would flip Claude’s view</span></h3><div class="option-grid">${decision.options.map((option) => optionCard(decision, option)).join('')}</div></section>` : ''}
    ${decision.position ? `<section class="claude-callout"><div class="claude-heading">${authorDot('claude')}Claude says</div><p>${escapeHtml(decision.position)}</p>${decision.flip ? `<p class="flip" title="What would flip it">🔄 ${escapeHtml(decision.flip)}</p>` : ''}</section>` : ''}
    ${decision.claudeReply ? `<section class="claude-callout"><div class="claude-heading">${authorDot('claude')}Claude</div><p>${escapeHtml(decision.claudeReply)}</p></section>` : ''}
    <div class="research-slot"></div>
    <div class="answer-slot"></div>
  </article>`;
}

function buildDecisionCard(context: PhaseContext, decision: Decision): HTMLElement {
  const { board } = context;
  const card = htmlElement(decisionCardMarkup(board, decision));

  const research = board.research.filter(
    (item) => item.decisionIds.includes(decision.id) || item.ideaIds.some((ideaId) => decision.sourceIdeaIds.includes(ideaId)),
  );

  if (research.length) {
    const slot = card.querySelector('.research-slot')!;

    slot.append(htmlElement(`<h3 class="card-section-title">${icon('search', 12)} Research</h3>`), ...research.map((item) => researchCard(item, board, context.researchDisclosures)));
  }

  const answerSlot = card.querySelector('.answer-slot')!;
  const isSettled = handledStates.has(decision.state);

  if (isSettled) answerSlot.append(buildOutcome(context, decision));

  // Claude can settle a point while User still answers it; the unsent answer then stays below the outcome.
  if (!isSettled || hasUnsentAnswer(context.drafts, decision.id)) answerSlot.append(buildAnswerArea(context, decision, card));

  // Last, so that a class inside the mock-up cannot pass for a part of the card in the lookups above.
  if (decision.illustration) partOf(card, '.illustration').append(illustrationContent(decision.illustration));

  return card;
}

export function optionCard(decision: Decision, option: DecisionOption): string {
  const chosen = decision.answer?.optionKey === option.key;

  const row = (label: string, title: string, text: string) =>
    text.trim() ? `<div class="option-row"><span class="option-row-label" title="${title}">${label}</span><span>${escapeHtml(text)}</span></div>` : '';

  return `<div class="option-card${chosen ? ' chosen' : ''}" data-author="${escapeHtml(option.author)}" data-choice="${escapeHtml(option.key)}" data-focus-key="option ${escapeHtml(decision.id)} ${escapeHtml(option.key)}" role="button" tabindex="0">
    <h4><span class="option-key">${escapeHtml(option.key)}</span>${escapeHtml(option.label)}${decision.positionOptionKey === option.key ? `<span class="claude-pick">${authorDot('claude')}Claude</span>` : ''}</h4>
    ${row('👍', 'Strongest case for', option.caseFor)}${row('⚔️', 'Hardest case against', option.caseAgainst)}${row('→', 'Leads to', option.leadsTo)}
  </div>`;
}

/** The next point still waiting for an answer after this one, wrapping round to the top of the list. */
function nextOpenDecision(context: PhaseContext, current: Decision): Decision[] {
  const waiting = (decision: Decision) => decision.id !== current.id && (decision.state === 'open' || decision.state === 'toCheck');
  const index = context.board.decisions.findIndex((decision) => decision.id === current.id);
  const after = context.board.decisions.slice(index + 1).find(waiting) ?? context.board.decisions.slice(0, index).find(waiting);

  return after ? [after] : [];
}

function buildOutcome(context: PhaseContext, decision: Decision): HTMLElement {
  const area = htmlElement(`<section class="outcome">
    <div><strong>${decision.state === 'decided' ? 'Decided' : 'Dropped'}</strong>${decision.outcome ? ` · ${escapeHtml(decision.outcome)}` : ''}</div>
    <button type="button" class="button" data-focus-key="reopen ${escapeHtml(decision.id)}">Reopen</button>
  </section>`);

  area.querySelector('button')!.addEventListener('click', () => context.act([{ type: 'reopenDecision', decision: decision.id }], `${decision.id} reopened`));

  return area;
}

export function answerDraftKeys(decisionId: string) {
  return { remarkKey: `other-${decisionId}`, choiceKey: `choice-${decisionId}` };
}

export function hasUnsentAnswer(drafts: Drafts, decisionId: string): boolean {
  const { remarkKey, choiceKey } = answerDraftKeys(decisionId);

  return Boolean(drafts.get(remarkKey)?.trim() || drafts.get(choiceKey));
}

/** The option cards are the choices: click one to choose it and again to undo; Other is a card of its own below them. */
function buildAnswerArea(context: PhaseContext, decision: Decision, card: HTMLElement): HTMLElement {
  const { remarkKey, choiceKey } = answerDraftKeys(decision.id);
  const otherChoice = 'other';
  const answeredChoice = decision.answer ? (decision.answer.optionKey ?? otherChoice) : '';
  let choice = context.drafts.get(choiceKey) ?? answeredChoice;

  const area = htmlElement(`<section class="answer-area" aria-label="Your answer">
    ${decision.answer ? `<p class="answer-sent">${icon('check', 13, 2.6)}You answered ${decision.answer.optionKey ? `<strong>${escapeHtml(decision.answer.optionKey)}</strong>` : ''}${decision.answer.text ? ` “${escapeHtml(decision.answer.text)}”` : ''}<span class="muted"> · Claude takes it from here</span></p>` : ''}
    <form class="other-answer"><label class="answer-field"><textarea rows="2" data-draft-key="${escapeHtml(remarkKey)}"></textarea>${keyCap('Tab')}</label><button type="submit" class="button primary next-button" data-focus-key="next ${escapeHtml(decision.id)}">Next</button></form>
  </section>`);

  const form = area.querySelector('form')!;
  const input = form.querySelector('textarea')!;
  const send = form.querySelector<HTMLButtonElement>('button')!;
  let grid = card.querySelector('.option-grid');

  if (!grid) {
    grid = htmlElement('<div class="option-grid"></div>');
    card.querySelector('.answer-slot')!.before(grid);
  }

  grid.append(htmlElement(`<div class="option-card other-card" data-choice="${otherChoice}" data-focus-key="otherAnswer ${escapeHtml(decision.id)}" role="button" tabindex="0"><h4><span class="option-key">…</span>Other</h4><p class="muted">An answer of your own, typed below.</p></div>`));
  const choiceCards = [...grid.querySelectorAll<HTMLElement>('.option-card[data-choice]')];

  // An option alone is a full answer and the text is a remark on it; Other needs the text to be the answer.
  const refresh = () => {
    for (const choiceCard of choiceCards) {
      choiceCard.classList.toggle('selected', choiceCard.dataset.choice === choice);
      choiceCard.setAttribute('aria-pressed', String(choiceCard.dataset.choice === choice));
    }

    const chosen = decision.options.find((option) => option.key === choice);

    input.placeholder = chosen ? `A remark on ${chosen.key} (optional): “${chosen.key}, but …”` : choice === otherChoice ? 'Your answer: a third option, “the question is wrong”, “check this first”…' : 'Pick an option or Other';
    send.disabled = context.drafts.isSending(remarkKey) || !choice || (choice === otherChoice && input.value.trim() === '');
  };

  for (const choiceCard of choiceCards) {
    const toggle = () => {
      const key = choiceCard.dataset.choice ?? '';

      choice = choice === key ? '' : key;
      context.drafts.set(choiceKey, choice);
      refresh();

      if (choice === otherChoice) input.focus();
    };

    choiceCard.addEventListener('click', toggle);
    choiceCard.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      toggle();
    });
  }

  input.value = context.drafts.get(remarkKey) ?? '';
  input.addEventListener('input', () => {
    context.drafts.set(remarkKey, input.value);
    refresh();
  });
  // Enter answers, Shift+Enter starts a new line in a longer remark.
  input.addEventListener('keydown', (event) => {
    event.stopPropagation();

    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = input.value.trim();

    if (!choice || (choice === otherChoice && !text)) return;
    input.blur();

    const sending = context.drafts.sendAndRelease([remarkKey, choiceKey], () =>
      context.act(
        [
          { type: 'answerDecision', decision: decision.id, option: choice === otherChoice ? null : choice, text: text || null },
          ...nextOpenDecision(context, decision).map((next): Action => ({ type: 'focusDecision', decision: next.id })),
        ],
        `${decision.id}: sent to Claude`,
      ),
    );

    refresh();
    void sending.then(() => context.rerender());
  });
  refresh();

  return area;
}

function buildAssumptionsCard(context: PhaseContext, decision: Decision): HTMLElement {
  const card = htmlElement(`<article class="phase-card decision-card">
    <header class="decision-header"><span class="decision-number">A</span><span class="kind-chip">Working assumptions</span><span class="state-pill state-${stateMarks[decision.state].className}">${stateMarks[decision.state].label}</span></header>
    <h2 class="phase-title">${escapeHtml(decision.title)}</h2>
    <p class="muted">Built on without being confirmed. Confirm what holds; pull out what needs its own decision.</p>
    <ul class="assumption-list"></ul>
    <footer class="phase-footer"><button type="button" class="button primary" data-action="confirm" data-focus-key="confirmAssumptions">Confirm ticked</button></footer>
  </article>`);

  const { assumptionTicks } = context;
  assumptionTicks.follow(decision.assumptions);

  const list = card.querySelector('.assumption-list')!;
  decision.assumptions.forEach((assumption, index) => {
    const settled = assumption.confirmed || assumption.pulledOut;

    const row = htmlElement(`<li class="assumption-row${settled ? ' settled' : ''}">
      <label><input type="checkbox" ${settled ? 'disabled' : ''} ${assumption.confirmed || (!settled && assumptionTicks.isTicked(assumption)) ? 'checked' : ''} data-draft-key="assumption-${escapeHtml(assumption.text)}" />
        <span><span class="assumption-text">${escapeHtml(assumption.text)}</span>${assumption.reason ? `<span class="muted">${escapeHtml(assumption.reason)}</span>` : ''}</span></label>
      ${assumption.confirmed ? '<span class="state-pill state-decided">Confirmed</span>' : assumption.pulledOut ? '<span class="state-pill state-open">Pulled out</span>' : `<button type="button" class="text-button" data-focus-key="pullOut ${escapeHtml(assumption.text)}">Pull out</button>`}
    </li>`);

    const box = row.querySelector('input')!;

    box.addEventListener('change', () => assumptionTicks.setTicked(assumption, box.checked));
    row.querySelector('.text-button')?.addEventListener('click', () => context.act([{ type: 'pullOutAssumption', index, text: assumption.text }], 'Pulled out to decide on its own'));
    list.append(row);
  });
  const confirm = card.querySelector<HTMLButtonElement>('[data-action="confirm"]')!;
  confirm.disabled = decision.state === 'decided';
  confirm.addEventListener('click', () => {
    const assumptions = assumptionTicks.assumptionsToConfirm(decision.assumptions);

    if (assumptions.length) context.act([{ type: 'confirmAssumptions', assumptions }], `${assumptions.length} confirmed`);
  });

  return card;
}

// ——— Small parts ———

function decisionReference(board: Board, identifier: string): string {
  const decision = board.decisions.find((candidate) => candidate.id === identifier);

  return decision ? `<span class="decision-reference">${escapeHtml(decision.id)}</span> ${escapeHtml(decision.title)}` : escapeHtml(identifier);
}

/** What Claude still has to do on this point: process its answer, or check it against an answer it depends on. */
function pendingNote(decision: Decision): string {
  if (decision.state === 'answered') return 'Claude is processing your answer';

  if (decision.awaitingRecheck) return `Claude is checking this against the answer to ${decision.awaitingRecheck}`;

  return '';
}

function stateIcon(state: Decision['state']): string {
  if (state === 'decided') return icon('check', 13, 2.6);

  if (state === 'dropped') return icon('close', 12, 2.4);

  if (state === 'parked') return '<span class="pause-mark">‖</span>';

  if (state === 'waiting') return icon('search', 12);

  if (state === 'answered') return '<span class="dot answered"></span>';

  if (state === 'toCheck') return '<span class="to-check-mark">!</span>';

  return '<span class="dot"></span>';
}
