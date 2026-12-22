import type { Decision, PlanComment } from '../shared/board.ts';
import type { CommentDraft } from './CommentDrafts.ts';
import { focusField, focusKeysFor, giveFocusKeys, renderAroundFocus } from './FieldFocus.ts';
import { escapeHtml, htmlElement, icon } from './markup.ts';
import type { PhaseContext } from './PhaseContext.ts';
import { citedPlanMarkup } from './PlanCitations.ts';
import { excerptOf, planCommentPlaces } from './PlanCommentPlaces.ts';
import { reviewMark } from './ResearchCard.ts';

const endingChoices = ['Keep it here', 'Move it into a project’s docs', 'Hand it to a build session'];

export function renderPlan(container: HTMLElement, context: PhaseContext): void {
  renderAroundFocus(container, () => showPlan(container, context));
}

function showPlan(container: HTMLElement, context: PhaseContext): void {
  const { board } = context;
  const openCitationKey = container.querySelector<HTMLElement>('.citation-popover')?.dataset.openedBy;

  if (!board.plan) {
    container.replaceChildren(
      board.planProgress
        ? htmlElement(`<section class="phase-card plan-writing"><p class="drafting" role="status"><span class="spinner" aria-hidden="true"></span><span>Claude is writing the plan · ${escapeHtml(board.planProgress)}</span></p></section>`)
        : htmlElement(`<p class="phase-empty">No plan yet.</p>`),
    );

    return;
  }

  const layout = htmlElement(`<div class="plan-layout">
    <article class="phase-card plan-document">
      ${board.plan.updatedNote ? `<p class="plan-updated">Updated · ${escapeHtml(board.plan.updatedNote)}</p>` : ''}
      ${board.planProgress && board.plan.review?.state !== 'running' ? `<p class="drafting plan-progress" role="status"><span class="spinner small" aria-hidden="true"></span><span>${escapeHtml(board.planProgress)}</span></p>` : ''}
      <div class="plan-review">${reviewMark(board.plan.review, 'reviewed')}</div>
      <div class="plan-body">${citedPlanMarkup(board.plan.markdown, board.decisions, board.research)}</div>
      <footer class="plan-ending"></footer>
    </article>
    ${planDecisionsMarkup(board.decisions)}
  </div>`);

  for (const trigger of layout.querySelectorAll<HTMLElement>('[data-research]')) {
    trigger.addEventListener('click', (event) => {
      event.stopPropagation();
      context.showResearch([trigger.dataset.research!]);
    });
  }

  for (const trigger of layout.querySelectorAll<HTMLElement>('[data-decision]')) {
    trigger.addEventListener('click', (event) => {
      event.stopPropagation();
      openCitation(layout, trigger, context, trigger.dataset.decision!);
    });
  }

  layout.addEventListener('click', () => layout.querySelector('.citation-popover')?.remove());
  layout.querySelector('.plan-ending')!.append(buildEnding(context));
  giveFocusKeys([...layout.querySelectorAll<HTMLElement>('.plan-body :is(.citation, a)')], nameInPlan);
  addCommenting(layout.querySelector('.plan-body')!, context, (draftKey) => focusField(container, draftKey));
  container.replaceChildren(layout);

  const openedCitation = [...layout.querySelectorAll<HTMLElement>('[data-decision]')].find((trigger) => trigger.dataset.focusKey === openCitationKey);

  if (openedCitation) openCitation(layout, openedCitation, context, openedCitation.dataset.decision!);
}

/** Names a citation or a link by its block too: Claude can add another one of the same decision above it. */
function nameInPlan(element: HTMLElement): string {
  const { research, decision } = element.dataset;

  return `inPlan ${research ?? decision ?? element.getAttribute('href')} ${excerptOf(element.closest(commentableBlocks)?.textContent ?? '')}`;
}

export function planDecisionsMarkup(decisions: Decision[]): string {
  const cited = decisions.filter((decision) => decision.state === 'decided');
  const notSettled = decisions.filter((decision) => decision.state !== 'decided' && decision.state !== 'dropped' && decision.id !== 'A');

  return `<aside class="phase-card plan-decisions" aria-label="Decisions">
    <h2 class="decision-list-title">Decisions</h2>
    <ol>${cited.map((decision) => `<li><button type="button" class="citation-row" data-decision="${escapeHtml(decision.id)}" data-focus-key="besidePlan ${escapeHtml(decision.id)}"><span class="decision-number">#${escapeHtml(decision.id)}</span><span>${escapeHtml(decision.title)}</span></button></li>`).join('')}</ol>
    ${notSettled.length ? `<h3>Not settled</h3><ul>${notSettled.map((decision) => `<li><span class="decision-number">${escapeHtml(decision.id)}</span> ${escapeHtml(decision.title)} <span class="plan-mark">${decision.state === 'parked' ? 'Parked' : 'Open'}</span></li>`).join('')}</ul>` : ''}
  </aside>`;
}

/** The comments whose text is not in the plan any more, each with that text. */
export function strayCommentsMarkup(comments: PlanComment[]): string {
  if (comments.length === 0) return '';

  return `<section class="stray-comments" aria-label="Comments on text that is no longer in the plan">${comments.map(({ excerpt, text }) => `<p class="plan-comment" role="status"><span class="spinner small" aria-hidden="true"></span><span><span class="muted">On “${escapeHtml(excerpt)}”:</span> ${escapeHtml(text)}</span></p>`).join('')}</section>`;
}

const commentableBlocks = 'h1, h2, h3, p, li, tr';

export function commentButtonMarkup(focusKey: string): string {
  return `<button type="button" class="comment-button" data-focus-key="${escapeHtml(focusKey)}" aria-label="Comment on this part">${icon('plus', 12, 2.4)}</button>`;
}

/**
 * Lets the owner pin a comment to one block of the plan. Open comments show under their block with a spinner; each one
 * wakes Claude, who rewrites the plan in place and resolves it, after which it disappears. One whose text a rewrite took
 * out shows above the plan.
 */
function addCommenting(body: HTMLElement, context: PhaseContext, focusDraft: (draftKey: string) => void): void {
  const blocks = [...body.querySelectorAll<HTMLElement>(commentableBlocks)].filter((block) => !block.closest('li li'));
  const blockTexts = blocks.map((block) => block.textContent ?? '');
  const excerpts = blockTexts.map(excerptOf);
  const buttonKeys = focusKeysFor(excerpts.map((excerpt) => `commentOn ${excerpt}`));
  const focusedKey = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.focusKey : undefined;
  const anchors = blocks.map((block) => (block.tagName === 'TR' ? block.lastElementChild ?? block : block));
  const placedComments = planCommentPlaces(context.board.plan?.comments ?? [], blockTexts);

  body.insertAdjacentHTML('beforebegin', strayCommentsMarkup(placedComments.flatMap(({ comment, blockIndex }) => (blockIndex === null ? [comment] : []))));

  blocks.forEach((block, index) => {
    block.classList.add('commentable');
    const anchor = anchors[index]!;

    for (const { comment } of placedComments.filter(({ blockIndex }) => blockIndex === index)) {
      anchor.append(htmlElement(`<span class="plan-comment" role="status"><span class="spinner small" aria-hidden="true"></span>${escapeHtml(comment.text)}</span>`));
    }

    const button = htmlElement(commentButtonMarkup(buttonKeys[index]!));

    // It shows only under the pointer, which the browser does not see on a new block yet, and a button that does not show takes no focus.
    if (button.dataset.focusKey === focusedKey) {
      button.classList.add('had-focus');
      button.addEventListener('blur', () => button.classList.remove('had-focus'), { once: true });
    }

    button.addEventListener('click', (event) => {
      event.stopPropagation();
      body.closest('.plan-layout')?.querySelector('.citation-popover')?.remove();
      const draft = context.commentDrafts.open(index, excerpts[index]!);
      context.rerender();
      focusDraft(draft.key);
    });
    anchor.append(button);
  });

  for (const { draft, blockIndex } of context.commentDrafts.placedAmong(excerpts)) {
    (anchors[blockIndex] ?? body).append(buildCommentForm(context, draft, blockIndex));
  }
}

function buildCommentForm(context: PhaseContext, draft: CommentDraft, blockIndex: number): HTMLElement {
  const form = htmlElement(`<form class="comment-form"><textarea rows="2" placeholder="Your comment on this part" data-draft-key="${draft.key}"></textarea><button type="submit" class="button primary" data-focus-key="send ${draft.key}">Comment</button></form>`);
  const input = form.querySelector('textarea')!;

  input.value = draft.text;
  input.addEventListener('input', () => {
    draft.text = input.value;
  });
  input.addEventListener('keydown', (event) => {
    event.stopPropagation();

    if (event.key === 'Escape') {
      context.commentDrafts.close(draft);
      form.remove();
    }

    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      form.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    }
  });
  form.addEventListener('click', (event) => event.stopPropagation());
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = draft.text.trim();

    if (!text) return;
    const sending = context.commentDrafts.sendAndClose(draft, () => context.act([{ type: 'commentOnPlan', blockIndex, excerpt: draft.excerpt, text }]));

    form.remove();
    void sending.then(() => context.rerender());
  });

  return form;
}

function openCitation(layout: HTMLElement, trigger: HTMLElement, context: PhaseContext, identifier: string): void {
  layout.querySelector('.citation-popover')?.remove();
  const decision = context.board.decisions.find((candidate) => candidate.id === identifier);

  if (!decision) return;
  const popover = htmlElement(citationPopoverMarkup(decision));

  popover.dataset.openedBy = trigger.dataset.focusKey;
  popover.addEventListener('click', (event) => event.stopPropagation());
  popover.querySelector('button')!.addEventListener('click', () => {
    popover.remove();
    void context.act([{ type: 'reopenDecision', decision: decision.id }, { type: 'setPhase', phase: 'decide' }], `${decision.id} reopened`);
  });
  const layoutBounds = layout.getBoundingClientRect();
  const triggerBounds = trigger.getBoundingClientRect();
  popover.style.left = `${Math.min(triggerBounds.left - layoutBounds.left, layoutBounds.width - 380)}px`;
  popover.style.top = `${triggerBounds.bottom - layoutBounds.top + 8}px`;
  layout.append(popover);
}

export function citationPopoverMarkup(decision: Decision): string {
  const chosen = decision.options.find((option) => option.key === decision.answer?.optionKey);

  return `<div class="popover citation-popover" role="dialog">
    <h3>#${escapeHtml(decision.id)} · ${escapeHtml(decision.title)}</h3>
    ${chosen ? `<p class="body-text"><strong>${escapeHtml(chosen.key)}</strong> · ${escapeHtml(chosen.label)}</p>` : ''}
    ${decision.outcome ? `<p>${escapeHtml(decision.outcome)}</p>` : ''}
    <div class="actions"><button type="button" class="button" data-focus-key="reopenCited ${escapeHtml(decision.id)}">${icon('undo', 13)}Reopen in Decide</button></div>
  </div>`;
}

export function endingMarkup(): string {
  return `<section class="ending">
    <h3>End the session</h3>
    <div class="actions">${endingChoices.map((choice) => `<button type="button" class="button" data-focus-key="endSession ${escapeHtml(choice)}">${choice}</button>`).join('')}</div>
  </section>`;
}

function buildEnding(context: PhaseContext): HTMLElement {
  const { board } = context;

  if (board.ending) return htmlElement(`<p class="muted">${icon('check', 13, 2.6)} Session ended: ${escapeHtml(board.ending)}. Claude takes it from here.</p>`);

  const ending = htmlElement(endingMarkup());

  ending.querySelectorAll('button').forEach((button, index) =>
    button.addEventListener('click', () => context.act([{ type: 'endSession', choice: endingChoices[index]! }])),
  );

  return ending;
}
