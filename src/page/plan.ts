import { marked } from 'marked';
import type { Decision, Research } from '../shared/board.ts';
import { escapeHtml, htmlElement, icon } from './markup.ts';
import type { PhaseContext } from './PhaseContext.ts';
import { reviewMark } from './ResearchCard.ts';

const endingChoices = ['Keep it here', 'Move it into a project’s docs', 'Hand it to a build session'];

export function renderPlan(container: HTMLElement, context: PhaseContext): void {
  const { board } = context;

  if (!board.plan) {
    container.replaceChildren(
      board.planProgress
        ? htmlElement(`<section class="phase-card plan-writing"><p class="drafting" role="status"><span class="spinner" aria-hidden="true"></span><span>Claude is writing the plan · ${escapeHtml(board.planProgress)}</span></p></section>`)
        : htmlElement(`<p class="phase-empty">No plan yet.</p>`),
    );

    return;
  }

  const documentHtml = markCitations(marked.parse(board.plan.markdown, { async: false }), board.decisions, board.research);
  const cited = board.decisions.filter((decision) => decision.state === 'decided');
  const notSettled = board.decisions.filter((decision) => decision.state !== 'decided' && decision.state !== 'dropped' && decision.id !== 'A');

  const layout = htmlElement(`<div class="plan-layout">
    <article class="phase-card plan-document">
      ${board.plan.updatedNote ? `<p class="plan-updated">Updated · ${escapeHtml(board.plan.updatedNote)}</p>` : ''}
      ${board.planProgress && board.plan.review?.state !== 'running' ? `<p class="drafting plan-progress" role="status"><span class="spinner small" aria-hidden="true"></span><span>${escapeHtml(board.planProgress)}</span></p>` : ''}
      <div class="plan-review">${reviewMark(board.plan.review, 'reviewed')}</div>
      <div class="plan-body">${documentHtml}</div>
      <footer class="plan-ending"></footer>
    </article>
    <aside class="phase-card plan-decisions" aria-label="Decisions">
      <h2 class="decision-list-title">Decisions</h2>
      <ol>${cited.map((decision) => `<li><button type="button" class="citation-row" data-decision="${decision.id}"><span class="decision-number">#${decision.id}</span><span>${escapeHtml(decision.title)}</span></button></li>`).join('')}</ol>
      ${notSettled.length ? `<h3>Not settled</h3><ul>${notSettled.map((decision) => `<li><span class="decision-number">${decision.id}</span> ${escapeHtml(decision.title)} <span class="plan-mark">${decision.state === 'parked' ? 'Parked' : 'Open'}</span></li>`).join('')}</ul>` : ''}
    </aside>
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
  addCommenting(layout.querySelector('.plan-body')!, context);
  container.replaceChildren(layout);
}

const commentableBlocks = 'h1, h2, h3, p, li, tr';

/**
 * Lets the owner pin a comment to one block of the plan. Open comments show under their block with a spinner; each one
 * wakes Claude, who rewrites the plan in place and resolves it, after which it disappears.
 */
function addCommenting(body: HTMLElement, context: PhaseContext): void {
  const comments = context.board.plan?.comments ?? [];
  const blocks = [...body.querySelectorAll<HTMLElement>(commentableBlocks)].filter((block) => !block.closest('li li'));

  blocks.forEach((block, index) => {
    block.classList.add('commentable');
    const excerpt = (block.textContent ?? '').trim().slice(0, 160);
    const anchor = block.tagName === 'TR' ? block.lastElementChild ?? block : block;

    for (const comment of comments.filter((candidate) => candidate.blockIndex === index)) {
      anchor.append(htmlElement(`<span class="plan-comment" role="status"><span class="spinner small" aria-hidden="true"></span>${escapeHtml(comment.text)}</span>`));
    }

    const button = htmlElement(`<button type="button" class="comment-button" aria-label="Comment on this part">${icon('plus', 12, 2.4)}</button>`);

    button.addEventListener('click', (event) => {
      event.stopPropagation();
      body.querySelector('.comment-form')?.remove();
      const form = htmlElement(`<form class="comment-form"><textarea rows="2" placeholder="Your comment on this part"></textarea><button type="submit" class="button primary">Comment</button></form>`);
      const input = form.querySelector('textarea')!;

      input.addEventListener('keydown', (keyEvent) => {
        keyEvent.stopPropagation();

        if (keyEvent.key === 'Escape') form.remove();

        if (keyEvent.key === 'Enter' && !keyEvent.shiftKey) {
          keyEvent.preventDefault();
          form.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
        }
      });
      form.addEventListener('click', (clickEvent) => clickEvent.stopPropagation());
      form.addEventListener('submit', (submitEvent) => {
        submitEvent.preventDefault();
        const text = input.value.trim();

        if (!text) return;
        context.act([{ type: 'commentOnPlan', blockIndex: index, excerpt, text }]);
        form.remove();
      });
      anchor.append(form);
      input.focus();
    });
    anchor.append(button);
  });
}

/** Turns `#D3` into a button that opens the decision, and `[Proposed]` / `[Open]` into marks inside the prose. */
function markCitations(html: string, decisions: Decision[], research: Research[]): string {
  const known = new Set(decisions.map((decision) => decision.id));
  const knownResearch = new Set(research.map((item) => item.id));

  return html
    .replace(/#(R\d+)\b/g, (match, identifier: string) =>
      knownResearch.has(identifier) ? `<button type="button" class="citation research-citation" data-research="${identifier}">${icon('search', 11)}${identifier}</button>` : match,
    )
    .replace(/#(D\d+[a-z]?)\b/g, (match, identifier: string) =>
      known.has(identifier) ? `<button type="button" class="citation" data-decision="${identifier}">#${identifier}</button>` : match,
    )
    .replace(/\[(Proposed|Open)\]/g, (_match, word: string) => `<span class="plan-mark ${word.toLowerCase()}">${word}</span>`);
}

function openCitation(layout: HTMLElement, trigger: HTMLElement, context: PhaseContext, identifier: string): void {
  layout.querySelector('.citation-popover')?.remove();
  const decision = context.board.decisions.find((candidate) => candidate.id === identifier);

  if (!decision) return;
  const chosen = decision.options.find((option) => option.key === decision.answer?.optionKey);

  const popover = htmlElement(`<div class="popover citation-popover" role="dialog">
    <h3>#${decision.id} · ${escapeHtml(decision.title)}</h3>
    ${chosen ? `<p class="body-text"><strong>${chosen.key}</strong> · ${escapeHtml(chosen.label)}</p>` : ''}
    ${decision.outcome ? `<p>${escapeHtml(decision.outcome)}</p>` : ''}
    <div class="actions"><button type="button" class="button">${icon('undo', 13)}Reopen in Decide</button></div>
  </div>`);

  popover.addEventListener('click', (event) => event.stopPropagation());
  popover.querySelector('button')!.addEventListener('click', () =>
    context.act([{ type: 'reopenDecision', decision: decision.id }, { type: 'setPhase', phase: 'decide' }], `${decision.id} reopened`),
  );
  const layoutBounds = layout.getBoundingClientRect();
  const triggerBounds = trigger.getBoundingClientRect();
  popover.style.left = `${Math.min(triggerBounds.left - layoutBounds.left, layoutBounds.width - 380)}px`;
  popover.style.top = `${triggerBounds.bottom - layoutBounds.top + 8}px`;
  layout.append(popover);
}

function buildEnding(context: PhaseContext): HTMLElement {
  const { board } = context;

  if (board.ending) return htmlElement(`<p class="muted">${icon('check', 13, 2.6)} Session ended: ${escapeHtml(board.ending)}. Claude takes it from here.</p>`);

  const ending = htmlElement(`<section class="ending">
    <h3>End the session</h3>
    <div class="actions">${endingChoices.map((choice) => `<button type="button" class="button">${choice}</button>`).join('')}</div>
  </section>`);

  ending.querySelectorAll('button').forEach((button, index) =>
    button.addEventListener('click', () => context.act([{ type: 'endSession', choice: endingChoices[index]! }])),
  );

  return ending;
}
