import type { Phase } from '../shared/board.ts';
import { ActionSender } from './ActionSender.ts';
import { type LiveBoard, followBoard } from './api.ts';
import { AssumptionTicks } from './AssumptionTicks.ts';
import { CommentDrafts } from './CommentDrafts.ts';
import { focusOtherAnswer, renderDecide } from './decide.ts';
import { DetailPanel } from './detail.ts';
import { Drafts } from './Drafts.ts';
import { ExploreView } from './explore/ExploreView.ts';
import { HelpPanel } from './HelpPanel.ts';
import { partOf } from './markup.ts';
import { ModelView } from './model/ModelView.ts';
import type { PhaseContext } from './PhaseContext.ts';
import { PhaseGate } from './phaseGate.ts';
import { PhaseTabs, visiblePhases } from './PhaseTabs.ts';
import { renderPlan } from './plan.ts';
import { ResearchPanel } from './research.ts';
import { mountThemeControl } from './theme.ts';
import { Toasts } from './Toasts.ts';

const FIELDS = 'input, textarea, [contenteditable="true"]';

let board: LiveBoard | null = null;

/** What User typed or ticked in Decide and Plan but has not sent yet. */
const unsent = { drafts: new Drafts(), assumptionTicks: new AssumptionTicks(), commentDrafts: new CommentDrafts() };

const connectionNote = partOf(document, '#connection');
const topic = partOf(document, '#topic');
const decideView = partOf(document, '#decide-view');
const planView = partOf(document, '#plan-view');
const graphCard = partOf(document, '#graph-card');

const toasts = new Toasts(partOf(document, '#toast-stack'));
const { act, undo } = new ActionSender(toasts, render);
const modelView = new ModelView({ container: partOf(document, '#model-view'), showFailure: (message) => toasts.showFailure(message) });
const phaseGate = new PhaseGate(() => void modelView.draftDecisions());
const phaseTabs = new PhaseTabs(partOf(document, '.phase-control'), (phase) => void requestPhase(phase));
const researchPanel = new ResearchPanel();
const detailPanel = new DetailPanel(() => exploreView.settleView());
const helpPanel = new HelpPanel(partOf(document, '#help-panel'));

const exploreView = new ExploreView({
  container:       graphCard,
  act,
  undo,
  openDetail:      () => detailPanel.whatIsOpen(),
  showDetail:      (ideaId, balloon) => board && detailPanel.show(ideaId, board, balloon),
  closeDetail:     () => detailPanel.close(),
  showResearch:    (researchId) => showResearch([researchId]),
  researchSection: (shownBoard) => researchPanel.listSection(shownBoard),
  rerenderPage:    render,
});

mountThemeControl(partOf(document, '#theme-slot'));

helpPanel.render('explore', visiblePhases(false));

partOf(document, '#help-button').addEventListener('click', () => helpPanel.toggle());

document.addEventListener('keydown', handleKey);

// Two frames on, the first render is on screen, and from there on changes may move.
requestAnimationFrame(() => requestAnimationFrame(() => (document.documentElement.dataset.motion = 'ready')));

followBoard(
  (arrived) => {
    board = arrived;
    renderPhase(arrived);
    exploreView.receive(arrived);
  },
  (connected) => {
    connectionNote.hidden = connected;
  },
);

function render(): void {
  if (!board) return;
  renderPhase(board);
  exploreView.render();
}

/** Comes before the graph renders: balloons can only be measured on a card that shows. */
function renderPhase(shown: LiveBoard): void {
  topic.textContent = shown.topic;
  document.title = `${shown.topic} · Board`;
  document.body.dataset.phase = shown.phase;
  decideView.hidden = shown.phase !== 'decide';
  planView.hidden = shown.phase !== 'plan';
  graphCard.hidden = shown.phase !== 'explore';

  phaseTabs.render(shown);
  helpPanel.render(shown.phase, visiblePhases(shown.modelStarted));
  modelView.receive(shown);
  phaseGate.refresh(shown, act);
  researchPanel.render(shown);
  detailPanel.render(shown);
  renderDecideOrPlan(shown);
}

function renderDecideOrPlan(shown: LiveBoard): void {
  const context: PhaseContext = { board: shown, act, ...unsent, showResearch, rerender: () => board && renderDecideOrPlan(board) };

  if (shown.phase === 'decide') renderDecide(decideView, context);

  if (shown.phase === 'plan') renderPlan(planView, context);
}

function showResearch(researchIds: string[]): void {
  if (board) researchPanel.show(researchIds, board);
}

async function requestPhase(phase: Phase): Promise<void> {
  await modelView.flush();

  if (board) phaseGate.request(phase, board, act);
}

// ——— Keys ———

function handleKey(event: KeyboardEvent): void {
  if (event.target instanceof Element && event.target.closest(FIELDS)) return;

  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const pageAction = pageActionFor(event);

  if (pageAction) {
    event.preventDefault();
    pageAction();
  } else if (board?.phase === 'explore' && !modelView.isAsking()) {
    // The graph's keys belong to Explore; elsewhere they would act on a graph that is not on screen.
    exploreView.handleKey(event);
  }
}

/** What a key does on every page, or on the one in view when that is not Explore. */
function pageActionFor({ key, shiftKey }: KeyboardEvent): (() => void) | null {
  if (key === '?' || key === '`') return () => helpPanel.toggle();

  if (key === 'Escape') return backOut;

  if (!board || modelView.isAsking()) return null;
  const chosenPhase = visiblePhases(board.modelStarted)[Number(key) - 1];

  if (chosenPhase && chosenPhase !== board.phase) return () => void requestPhase(chosenPhase);

  if (board.phase === 'model' && key.toLowerCase() === 'z') return undo;

  if (board.phase === 'decide' && board.decisionsStarted && key === 'Tab' && !shiftKey) return () => focusOtherAnswer(decideView);

  return null;
}

/** Closes what lies on top first. */
function backOut(): void {
  if (modelView.isAsking()) modelView.stopAsking();
  else if (phaseGate.isOpen()) phaseGate.close();
  else if (researchPanel.isOpen()) researchPanel.close();
  else if (detailPanel.isOpen()) detailPanel.close();
  else if (helpPanel.isOpen()) helpPanel.toggle(false);
  else exploreView.backOut();
}
