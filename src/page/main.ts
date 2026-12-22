import { type Action, type HoldingPlace, type Idea, PHASES, type Phase, holdingPlaces, isHoldingPlace, phaseTitles, placeTitles, possibilitiesLimit } from '../shared/board.ts';
import { type LiveBoard, followBoard, sendActions, sendUndo } from './api.ts';
import { GraphView, ideaIdOfNode, researchIdOfNode } from './graph.ts';
import { authorDot, escapeHtml, htmlElement, icon, keyCap } from './markup.ts';
import { type PhaseContext, focusOtherAnswer, focusedDecision, renderDecide } from './decide.ts';
import { DetailPanel } from './detail.ts';
import { PhaseGate } from './phaseGate.ts';
import { mountThemeControl } from './theme.ts';
import { ResearchPanel } from './research.ts';
import { renderPlan } from './plan.ts';
import { ModelView } from './model/ModelView.ts';

const freshMilliseconds = 4000;
const hoverReleaseMilliseconds = 220;
const toastMilliseconds = 5000;
const zoomStep = 1.25;

// Every shortcut sits under the left hand, so the right hand can stay on the mouse.
function holdingPlaceForKey(key: string): HoldingPlace | undefined {
  if (key === 'd') return 'outOfScope';

  if (key === 'a') return 'parked';


  return undefined;
}

const movedMessages: Record<HoldingPlace, string> = { outOfScope: 'is out of scope', parked: 'is parked' };

interface PendingCut {
  ideaId:       string;
  to:           HoldingPlace;
  dependentIds: string[];
}

interface FindState {
  query:      string;
  matchIndex: number;
}

interface PageState {
  board:            LiveBoard | null;
  hoveredNodeId:    string | null;
  hoveredArrivalId: string | null;
  hoveredRowId:     string | null;
  selectedNodeIds:  string[];
  pendingCut:       PendingCut | null;
  find:             FindState | null;
  renaming:         boolean;
  freshIdeas:       Map<string, number>;
  risenLists:       Map<HoldingPlace, number>;
  collapsedLists:   Set<HoldingPlace>;
  listsOpen:        boolean;
  drafts:           Map<string, string>;
  shownPhase:       Phase | null;
  /** How many phases the keys panel lists; the Model step adds one. */
  helpedPhaseCount: number;
}

const state: PageState = {
  board:            null,
  hoveredNodeId:    null,
  hoveredArrivalId: null,
  hoveredRowId:     null,
  selectedNodeIds:  [],
  pendingCut:       null,
  find:             null,
  renaming:         false,
  freshIdeas:       new Map<string, number>(),
  risenLists:       new Map<HoldingPlace, number>(),
  collapsedLists:   new Set<HoldingPlace>(),
  listsOpen:        false,
  drafts:           new Map<string, string>(),
  shownPhase:       null,
  helpedPhaseCount: 0,
};

let hoverReleaseTimer: ReturnType<typeof setTimeout> | undefined;
let freshTimer: ReturnType<typeof setTimeout> | undefined;
const overlayAnchors: { element: HTMLElement; nodeId: string; placement: 'hint' | 'popover' }[] = [];

const graphArea = requireElement('graph-area');
const overlayLayer = requireElement('overlay-layer');
const arrivalStrip = requireElement('arrival-strip');
const holdingPanel = requireElement('holding-panel');
const toastStack = requireElement('toast-stack');
const helpPanel = requireElement('help-panel');
const emptyState = requireElement('empty-state');
const decideView = requireElement('decide-view');
const planView = requireElement('plan-view');
const graphCard = requireElement('graph-card');
const modelView = new ModelView({ container: requireElement('model-view'), showFailure: (message) => showToast(message, { error: true }) });
const phaseGate = new PhaseGate(() => void modelView.draftDecisions());
const researchPanel = new ResearchPanel();
const detailPanel = new DetailPanel();

for (const phaseButton of document.querySelectorAll<HTMLElement>('.phase[data-phase]')) {
  const phase = PHASES.find((candidate) => candidate === phaseButton.dataset.phase);

  if (phase) phaseButton.addEventListener('click', () => void requestPhase(phase));
}

const findBox = buildFindBox();

const graph = new GraphView(graphArea, {
  onHoverNode(nodeId) {
    if (nodeId) {
      clearTimeout(hoverReleaseTimer);

      if (state.hoveredNodeId !== nodeId) {
        state.hoveredNodeId = nodeId;
        renderInteraction();
      }
    } else {
      scheduleHoverRelease();
    }
  },
  onClickNode(nodeId, event) {
    const researchId = researchIdOfNode(nodeId);

    if (researchId && state.board) {
      researchPanel.show([researchId], state.board);

      return;
    }

    if (!ideaIdOfNode(nodeId)) {
      const clusterId = nodeId.slice('cluster:'.length);
      act([{ type: 'foldCluster', cluster: clusterId, folded: false }]);

      return;
    }

    if (event.shiftKey) {
      state.selectedNodeIds = state.selectedNodeIds.includes(nodeId)
        ? state.selectedNodeIds.filter((selected) => selected !== nodeId)
        : [...state.selectedNodeIds, nodeId].slice(-2);
    } else {
      state.selectedNodeIds = state.selectedNodeIds.length === 1 && state.selectedNodeIds[0] === nodeId ? [] : [nodeId];

      if (state.selectedNodeIds.length === 1 && state.board) detailPanel.show(nodeId, state.board);
      else detailPanel.close();
    }

    renderInteraction();
  },
  onClickBackground() {
    if (state.selectedNodeIds.length === 0) return;
    state.selectedNodeIds = [];
    renderInteraction();
  },
  onFoldCluster(clusterId) {
    act([{ type: 'foldCluster', cluster: clusterId, folded: true }]);
  },
});

graph.onTick(positionOverlays);

const zoomControls = buildZoomControls();

buildLegend();

graph.onViewChange((followsFit) => zoomControls.fitButton.setAttribute('aria-pressed', String(followsFit)));

mountThemeControl(requireElement('theme-slot'));

requestAnimationFrame(() => requestAnimationFrame(() => (document.documentElement.dataset.motion = 'ready')));

requireElement('help-button').addEventListener('click', () => toggleHelp());

document.addEventListener('keydown', handleKey);

renderHelp();

followBoard(
  (board) => {
    noteChanges(state.board, board);
    state.board = board;
    dropStaleInteraction(board);
    renderBoard();
  },
  (connected) => {
    requireElement('connection').hidden = connected;
  },
);

// ——— Rendering ———

function renderBoard(): void {
  const board = state.board;

  if (!board) return;
  requireElement('topic').textContent = board.topic;
  document.title = `${board.topic} · Board`;
  const onBoard = board.ideas.filter((idea) => idea.place === 'board');
  emptyState.hidden = onBoard.length > 0;
  renderPhase(board);
  graph.update(board);
  renderArrivals();
  renderHoldingLists();
  renderInteraction();
}

function phaseContext(): PhaseContext {
  return { board: state.board!, act: (actions, toastMessage) => void act(actions, toastMessage), drafts: state.drafts, showResearch: (researchIds) => researchPanel.show(researchIds, state.board!), rerender: () => renderDecide(decideView, phaseContext()) };
}

function renderPhase(board: LiveBoard): void {
  document.body.dataset.phase = board.phase;
  const visiblePhases = visiblePhasesOf(board);

  for (const phaseButton of document.querySelectorAll<HTMLElement>('.phase[data-phase]')) {
    const active = phaseButton.dataset.phase === board.phase;
    const position = visiblePhases.findIndex((phase) => phase === phaseButton.dataset.phase);
    const phaseKey = phaseButton.querySelector('kbd');
    phaseButton.hidden = position < 0;

    if (phaseKey) phaseKey.textContent = String(position + 1);
    phaseButton.classList.toggle('active', active);
    phaseButton.setAttribute('aria-pressed', String(active));
  }

  decideView.hidden = board.phase !== 'decide';
  planView.hidden = board.phase !== 'plan';
  graphCard.hidden = board.phase !== 'explore';

  modelView.receive(board);
  phaseGate.refresh(board, (actions) => void act(actions));
  researchPanel.render(board);
  detailPanel.render(board);

  if (board.phase === 'decide') renderDecide(decideView, phaseContext());

  if (board.phase === 'plan') renderPlan(planView, phaseContext());

  if (state.helpedPhaseCount !== visiblePhases.length) {
    state.helpedPhaseCount = visiblePhases.length;
    renderHelp(board.phase);
  }

  if (state.shownPhase !== board.phase) {
    state.shownPhase = board.phase;
    renderHelp(board.phase);
    requestAnimationFrame(() => graph.fitToView());
  }
}

function renderInteraction(): void {
  renderDecorations();
  renderOverlays();
  renderArrivals();
  renderHoldingLists();
}

function renderDecorations(): void {
  const board = state.board;

  if (!board) return;
  const classesByNode = new Map<string, string[]>();

  const add = (nodeId: string | null, className: string) => {
    if (!nodeId) return;
    classesByNode.set(nodeId, [...(classesByNode.get(nodeId) ?? []), className]);
  };

  const now = Date.now();

  for (const [ideaId, until] of state.freshIdeas) if (until > now) add(nodeIdOfIdeaId(ideaId), 'fresh');

  if (state.hoveredNodeId && !state.pendingCut) add(state.hoveredNodeId, 'hovered');

  for (const nodeId of state.selectedNodeIds) add(nodeId, 'selected');

  let affectedNodeIds = new Set<string>();

  if (state.pendingCut) {
    add(state.pendingCut.ideaId, 'cutting');
    affectedNodeIds = new Set(state.pendingCut.dependentIds.map(nodeIdOfIdeaId).filter((nodeId): nodeId is string => nodeId !== null));

    for (const nodeId of affectedNodeIds) add(nodeId, 'affected');
  }

  graph.setAffectedEdges(state.pendingCut?.ideaId ?? null, affectedNodeIds);

  const matches = findMatches();

  if (state.find && state.find.query) {
    for (const nodeId of graph.visibleNodeIds()) add(nodeId, 'quiet');
    const current = matches[state.find.matchIndex];

    for (const nodeId of matches) if (nodeId !== current) classesByNode.set(nodeId, (classesByNode.get(nodeId) ?? []).filter((name) => name !== 'quiet'));

    if (current) add(current, 'found');
  }

  const rowIdea = state.hoveredRowId ? board.ideas.find((idea) => idea.id === state.hoveredRowId) : undefined;

  if (rowIdea) {
    for (const link of board.links) {
      const neighbourId = link.from === rowIdea.id ? link.to : link.to === rowIdea.id ? link.from : null;

      if (neighbourId) add(nodeIdOfIdeaId(neighbourId), 'highlighted');
    }
  }

  if (board.phase === 'decide') {
    for (const ideaId of focusedDecision(board)?.sourceIdeaIds ?? []) add(nodeIdOfIdeaId(ideaId), 'highlighted');
  }

  graph.showGhost(rowIdea?.id ?? null, rowIdea?.label ?? '');
  graph.setNodeClasses(classesByNode);
}

function renderOverlays(): void {
  const board = state.board;
  overlayLayer.replaceChildren();
  overlayAnchors.length = 0;

  if (!board) return;

  if (state.pendingCut) {
    overlayLayer.append(anchored(buildCutNotice(state.pendingCut), state.pendingCut.ideaId, 'popover'));
  } else if (state.hoveredNodeId && !state.renaming) {
    const idea = ideaOfNode(state.hoveredNodeId);

    if (idea?.proposedCutReason) {
      overlayLayer.append(anchored(buildProposedCutPopover(idea), state.hoveredNodeId, 'popover'));
    } else if (idea) {
      overlayLayer.append(anchored(buildKeyHint(['D', 'A', 'X']), state.hoveredNodeId, 'hint'));
    } else {
      if (!researchIdOfNode(state.hoveredNodeId)) overlayLayer.append(anchored(buildKeyHint(['F']), state.hoveredNodeId, 'hint'));
    }
  }

  const mergePair = selectedIdeas();

  if (mergePair.length === 2) {
    const [keep, absorb] = mergePair;

    if (!keep || !absorb) return;

    const button = htmlElement(
      `<button type="button" class="button merge-bar">${icon('merge', 14)}Merge into ${escapeHtml(keep.label)} ${keyCap('G')}</button>`,
    );

    button.title = `${absorb.label} joins ${keep.label}, keeping both links`;
    button.addEventListener('click', () => mergeSelected());
    overlayLayer.append(button);
  }

  overlayLayer.append(findBox.element);
  findBox.element.hidden = state.find === null;
  positionOverlays();
}

function anchored(element: HTMLElement, nodeId: string, placement: 'hint' | 'popover'): HTMLElement {
  overlayAnchors.push({ element, nodeId, placement });

  if (placement === 'popover') {
    element.addEventListener('pointerenter', () => clearTimeout(hoverReleaseTimer));
    element.addEventListener('pointerleave', () => scheduleHoverRelease());
  }

  return element;
}

function positionOverlays(): void {
  const areaWidth = graphArea.clientWidth;
  const areaHeight = graphArea.clientHeight;

  for (const anchor of overlayAnchors) {
    const box = graph.boxOf(anchor.nodeId);

    if (!box) continue;

    if (anchor.placement === 'hint') {
      anchor.element.style.left = `${box.x}px`;
      anchor.element.style.top = `${box.y + box.height / 2 + 8}px`;
      continue;
    }

    const width = anchor.element.offsetWidth;
    const height = anchor.element.offsetHeight;
    const left = Math.min(Math.max(box.x - 40, 8), areaWidth - width - 8);
    const below = box.y + box.height / 2 + 10;
    const top = below + height > areaHeight - 8 ? box.y - box.height / 2 - 10 - height : below;
    anchor.element.style.left = `${left}px`;
    anchor.element.style.top = `${Math.max(top, 8)}px`;
  }
}

function buildKeyHint(keys: string[]): HTMLElement {
  return htmlElement(`<div class="key-hint">${keys.map(keyCap).join('')}</div>`);
}

function buildProposedCutPopover(idea: Idea): HTMLElement {
  const element = htmlElement(`<div class="popover compact" role="dialog">
    <div class="claude-heading">${authorDot('claude')}Claude proposes cutting this</div>
    <p class="body-text">${escapeHtml(idea.proposedCutReason ?? '')}</p>
    <div class="actions"><button type="button" class="button" data-answer="cut">Cut ${keyCap('D')}</button><button type="button" class="button" data-answer="keep">Keep ${keyCap('V')}</button></div>
  </div>`);

  element.querySelector('[data-answer="cut"]')!.addEventListener('click', () => answerProposedCut(idea, true));
  element.querySelector('[data-answer="keep"]')!.addEventListener('click', () => answerProposedCut(idea, false));

  return element;
}

function buildCutNotice(pendingCut: PendingCut): HTMLElement {
  const idea = ideaById(pendingCut.ideaId)!;
  const dependents = pendingCut.dependentIds.map(ideaById).filter((dependent): dependent is Idea => Boolean(dependent));
  const count = dependents.length;

  const objection = idea.cutObjection
    ? `<section class="claude-callout"><div class="claude-heading">${authorDot('claude')}Claude</div><p>${escapeHtml(idea.cutObjection)}</p></section>`
    : '';

  const element = htmlElement(`<div class="popover" role="dialog">
    <h3>${escapeHtml(idea.label)} ${escapeHtml(placeTitles[pendingCut.to].toLowerCase())}?</h3>
    <p>${count} ${count === 1 ? 'idea builds' : 'ideas build'} on this: ${dependents.map((dependent) => escapeHtml(dependent.label)).join(', ')}.</p>
    ${objection}
    <div class="actions"><button type="button" class="button" data-answer="keep">Keep</button><button type="button" class="button" data-answer="cut">Cut anyway</button></div>
  </div>`);

  element.querySelector('[data-answer="keep"]')!.addEventListener('click', () => cancelCut());
  element.querySelector('[data-answer="cut"]')!.addEventListener('click', () => confirmCut());

  return element;
}

/**
 * The possibilities row: up to ten ideas said but not yet on the graph, ranked from the left. Claude ranks them; you
 * drag one to reorder, click it (or hover and press T) to pull it in, or press D to drop it.
 */
function renderArrivals(): void {
  const board = state.board;

  if (!board) return;
  const possibilities = board.ideas.filter((idea) => idea.place === 'arrived').sort((first, second) => (first.rank ?? 0) - (second.rank ?? 0));
  arrivalStrip.hidden = possibilities.length === 0;
  arrivalStrip.replaceChildren(htmlElement(`<h2>Possibilities <span class="count-text">${possibilities.length} / ${possibilitiesLimit}</span></h2>`));
  let draggedId: string | null = null;

  possibilities.forEach((idea, index) => {
    const pill = htmlElement(`<button type="button" class="arrival" draggable="true" data-author="${idea.author}" data-idea-id="${escapeHtml(idea.id)}"><span class="rank">${index + 1}</span>${escapeHtml(idea.label)}</button>`);

    pill.classList.toggle('hovered', state.hoveredArrivalId === idea.id);
    pill.title = 'Click or T pulls it onto the graph, D drops it; drag to reorder';
    pill.addEventListener('pointerenter', () => setHoveredArrival(idea.id));
    pill.addEventListener('pointerleave', () => setHoveredArrival(null));
    pill.addEventListener('click', () => pullIn(idea));
    pill.addEventListener('dragstart', (event) => {
      draggedId = idea.id;
      event.dataTransfer?.setData('text/plain', idea.id);
      pill.classList.add('dragging');
    });
    pill.addEventListener('dragend', () => pill.classList.remove('dragging'));
    pill.addEventListener('dragover', (event) => {
      event.preventDefault();
      pill.classList.add('drop-target');
    });
    pill.addEventListener('dragleave', () => pill.classList.remove('drop-target'));
    pill.addEventListener('drop', (event) => {
      event.preventDefault();
      pill.classList.remove('drop-target');
      const movedId = draggedId ?? event.dataTransfer?.getData('text/plain');

      if (!movedId || movedId === idea.id) return;
      const order = possibilities.map((candidate) => candidate.id).filter((candidateId) => candidateId !== movedId);

      order.splice(order.indexOf(idea.id), 0, movedId);
      void act([{ type: 'rankPossibilities', ideas: order }]);
    });
    arrivalStrip.append(pill);
  });
}

function renderHoldingLists(): void {
  const board = state.board;

  if (!board) return;
  const now = Date.now();
  holdingPanel.replaceChildren();
  holdingPanel.classList.toggle('open', state.listsOpen);

  if (!state.listsOpen) {
    const summary = htmlElement(`<button type="button" class="holding-summary" aria-expanded="false">${holdingPlaces
      .map((place) => {
        const count = board.ideas.filter((idea) => idea.place === place).length;
        const risen = (state.risenLists.get(place) ?? 0) > now;

        return `<span class="summary-item${risen ? ' risen' : ''}">${placeTitles[place]} <span class="count-text">${count}</span></span>`;
      })
      .join('')}<span class="summary-item">Research <span class="count-text">${board.research.length}</span>${board.research.some((item) => item.state === 'running') ? '<span class="spinner small" aria-hidden="true"></span>' : ''}</span>${icon('chevronDown', 14)}</button>`);

    summary.addEventListener('click', () => toggleLists(true));
    holdingPanel.append(summary);

    return;
  }

  const closeButton = htmlElement(`<button type="button" class="holding-close" aria-label="Fold the lists">${icon('chevronUp', 14)}</button>`);
  closeButton.addEventListener('click', () => toggleLists(false));
  holdingPanel.append(closeButton);

  holdingPanel.append(researchPanel.listSection(board));

  for (const place of holdingPlaces) {
    const ideas = board.ideas.filter((idea) => idea.place === place).sort((first, second) => first.revision - second.revision);
    const collapsed = state.collapsedLists.has(place);
    const risen = (state.risenLists.get(place) ?? 0) > now;

    const section = htmlElement(`<section class="holding-list" aria-label="${placeTitles[place]}">
      <h2><button type="button" class="holding-toggle row-grid" aria-expanded="${!collapsed}">${icon(collapsed ? 'chevronRight' : 'chevronDown', 14)}<span>${placeTitles[place]}</span><span class="count-area">${risen ? `<span class="count-up">${icon('arrowUp', 12)}</span>` : ''}<span class="count-text">${ideas.length}</span></span></button></h2>
      <ul></ul>
    </section>`);

    section.querySelector('.holding-toggle')!.addEventListener('click', () => {
      if (collapsed) state.collapsedLists.delete(place);
      else state.collapsedLists.add(place);
      renderHoldingLists();
    });
    const list = section.querySelector('ul')!;

    if (!collapsed) {
      for (const idea of ideas) {
        const row = htmlElement(`<li class="holding-row row-grid" data-idea-id="${escapeHtml(idea.id)}">${authorDot(idea.author)}<span class="row-label">${escapeHtml(idea.label)}</span><button type="button" class="restore-button">${icon('undo', 13)}Restore ${keyCap('R')}</button></li>`);
        row.classList.toggle('hovered', state.hoveredRowId === idea.id);
        row.classList.toggle('fresh', (state.freshIdeas.get(idea.id) ?? 0) > now);
        row.addEventListener('pointerenter', () => setHoveredRow(idea.id));
        row.addEventListener('pointerleave', () => setHoveredRow(null));
        row.querySelector('.restore-button')!.addEventListener('click', () => restore(idea));
        list.append(row);
      }
    }

    holdingPanel.append(section);
  }
}

function toggleLists(open = !state.listsOpen): void {
  state.listsOpen = open;

  if (!open) setHoveredRow(null);
  renderHoldingLists();
}

function buildZoomControls() {
  const element = htmlElement(`<div class="zoom-controls" role="group" aria-label="Zoom">
    <button type="button" data-zoom="out" aria-label="Zoom out">${icon('minus', 15)}</button>
    <button type="button" data-zoom="fit" aria-label="Fit to view" aria-pressed="true">${icon('fit', 15)}</button>
    <button type="button" data-zoom="in" aria-label="Zoom in">${icon('plus', 15)}</button>
    <button type="button" data-zoom="legend" aria-label="Legend" aria-pressed="false">${icon('legend', 15)}</button>
  </div>`);

  element.querySelector('[data-zoom="out"]')!.addEventListener('click', () => graph.zoomBy(1 / zoomStep));
  element.querySelector('[data-zoom="in"]')!.addEventListener('click', () => graph.zoomBy(zoomStep));
  const fitButton = element.querySelector<HTMLElement>('[data-zoom="fit"]')!;
  fitButton.addEventListener('click', () => graph.fitToView());
  requireElement('graph-corner').prepend(element);

  return { element, fitButton };
}

function buildLegend(): void {
  const entry = (swatch: string, meaning: string) => `<li><span class="legend-swatch">${swatch}</span>${meaning}</li>`;
  const balloon = (className: string, author = '') => `<span class="legend-balloon ${className}"${author ? ` data-author="${author}"` : ''}></span>`;

  const line = (className: string) =>
    `<svg width="28" height="10" aria-hidden="true"><path class="edge ${className}" d="M 2 8 Q 14 0 25 7" />${className === 'builds-on' ? '<path class="arrow-head" d="M21,4 L27,8 L21,10 z" />' : ''}</svg>`;

  const element = htmlElement(`<section class="legend" aria-label="Legend" hidden>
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

  const button = zoomControls.element.querySelector<HTMLElement>('[data-zoom="legend"]')!;

  button.addEventListener('click', () => {
    element.hidden = !element.hidden;
    button.setAttribute('aria-pressed', String(!element.hidden));
  });
  requireElement('graph-corner').append(element);
}

/** The keys panel lists only the keys of the page in view, so `?` always answers for what is on screen. */
function renderHelp(phase: Phase = state.board?.phase ?? 'explore'): void {
  const rows = (entries: [string[], string][]) =>
    `<dl>${entries.map(([keys, meaning]) => `<dt>${keys.map(keyCap).join(' ')}</dt><dd>${meaning}</dd>`).join('')}</dl>`;

  const phases = visiblePhasesOf(state.board);

  const everywhere = `<section><h3>Everywhere</h3>${rows([[phases.map((_, index) => String(index + 1)), phases.map((visiblePhase) => phaseTitles[visiblePhase]).join(', ')], [['Esc'], 'Back out'], [['?'], 'These keys']])}</section>`;

  const sections: Record<Phase, string> = {
    explore: `<section><h3>On a balloon</h3>${rows([[['D'], 'Out of scope'], [['A'], 'Park'], [['X'], 'Delete from the board'], [['C'], 'Pin as central'], [['E'], 'Rename'], [['G'], 'Merge the selected'], [['F'], 'Fold or open a cluster']])}</section>
      <section><h3>Claude’s proposals</h3>${rows([[['T'], 'Pull a possibility in'], [['D'], 'Accept a cut'], [['V'], 'Keep'], [['R'], 'Restore from a list']])}</section>
      <section><h3>Graph</h3>${rows([[['Type'], 'Find a balloon'], [['Shift'], 'Click to select two'], [['W'], 'Fit to view'], [['Q'], 'Open or fold the lists'], [['Z'], 'Undo']])}</section>`,
    model:  `<section><h3>Modelling</h3>${rows([[['Tab'], 'Indent the code'], [['Shift', 'Tab'], 'Take the indent off'], [['⌘', 'Enter'], 'Model what is said'], [['Esc'], 'Leave a field'], [['Z'], 'Undo, outside a field']])}</section>`,
    decide: `<section><h3>Deciding</h3>${rows([[['Click'], 'Choose an option, again to undo'], [['Tab'], 'Type your remark or answer'], [['Enter'], 'Next: send and go on'], [['Shift', 'Enter'], 'New line in the remark']])}</section>`,
    plan:   `<section><h3>The plan</h3>${rows([[['+'], 'Comment on the part under the pointer'], [['Enter'], 'Send the comment'], [['Click'], 'Open a #D or #R citation']])}</section>`,
  };

  helpPanel.innerHTML = `<header><h2>Keys · ${phaseTitles[phase]}</h2><button type="button" class="close-button" aria-label="Close">${icon('close', 16)}</button></header>
  <div class="help-columns">${sections[phase]}${everywhere}</div>`;
  helpPanel.querySelector('.close-button')!.addEventListener('click', () => toggleHelp(false));
}

// ——— Interaction ———

function handleKey(event: KeyboardEvent): void {
  if (event.target instanceof Element && event.target.closest('input, textarea, [contenteditable="true"]')) return;

  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;

  if (key === '?' || key === '`') return consume(event, () => toggleHelp());

  if (key === 'Escape') return consume(event, () => backOut());

  if (modelView.isAsking()) return;
  const phase = state.board?.phase;

  const chosenPhase = visiblePhasesOf(state.board)[Number(key) - 1];

  if (chosenPhase && chosenPhase !== phase) return consume(event, () => void requestPhase(chosenPhase));

  if (phase === 'plan') return;

  if (phase === 'model' && key === 'z') return consume(event, () => undo());

  if (phase === 'decide' && state.board?.decisionsStarted) {

    if (key === 'Tab' && !event.shiftKey) return consume(event, () => focusOtherAnswer(decideView));
  }

  // The graph's keys belong to Explore; elsewhere they would act on a graph that is not on screen.
  if (phase !== 'explore') return;

  if (state.pendingCut) {
    if (key === 'Enter') return consume(event, () => confirmCut());

    return;
  }

  if (key === 'z') return consume(event, () => undo());

  if (key === '+' || key === '=') return consume(event, () => graph.zoomBy(zoomStep));

  if (key === '-') return consume(event, () => graph.zoomBy(1 / zoomStep));

  if (key === 'w' && !state.hoveredNodeId) return consume(event, () => graph.fitToView());

  if (key === 'q' && !state.hoveredNodeId) return consume(event, () => toggleLists());

  if (state.hoveredRowId) {
    const idea = ideaById(state.hoveredRowId);

    if (idea && key === 'r') return consume(event, () => restore(idea));
  }

  if (state.hoveredArrivalId) {
    const idea = ideaById(state.hoveredArrivalId);

    if (idea && (key === 't' || key === 'Enter')) return consume(event, () => pullIn(idea));

    if (idea && holdingPlaceForKey(key)) return consume(event, () => moveIdea(idea, holdingPlaceForKey(key)!));
  }

  if (state.hoveredNodeId) {
    const idea = ideaOfNode(state.hoveredNodeId);

    if (!idea) {
      if (key === 'f' && !researchIdOfNode(state.hoveredNodeId)) return consume(event, () => act([{ type: 'foldCluster', cluster: state.hoveredNodeId!.slice('cluster:'.length), folded: false }]));
    } else {
      if (idea.proposedCutReason && key === 'd') return consume(event, () => answerProposedCut(idea, true));

      if (key === 'x') return consume(event, () => deleteIdea(idea));

      if (holdingPlaceForKey(key)) return consume(event, () => requestCut(idea, holdingPlaceForKey(key)!));

      if (key === 'c') return consume(event, () => togglePin(idea));

      if (key === 'e') return consume(event, () => rename(idea));

      if (key === 'f' && idea.clusterId) return consume(event, () => act([{ type: 'foldCluster', cluster: idea.clusterId!, folded: true }]));

      if (idea.proposedCutReason && key === 'v') return consume(event, () => answerProposedCut(idea, false));

      if (key === 'g' && state.selectedNodeIds.length === 1 && state.selectedNodeIds[0] !== idea.id) {
        state.selectedNodeIds = [state.selectedNodeIds[0]!, idea.id];

        return consume(event, () => mergeSelected());
      }
    }
  }

  if (key === 'g' && selectedIdeas().length === 2) return consume(event, () => mergeSelected());

  if (event.key.length === 1 && /\S/.test(event.key) && !state.hoveredNodeId) return consume(event, () => openFind(event.key));
}

function consume(event: KeyboardEvent, action: () => void): void {
  event.preventDefault();
  action();
}

/** The Model step is optional: it has a tab, and a key, only once it was asked for. */
function visiblePhasesOf(board: LiveBoard | null): Phase[] {
  return PHASES.filter((phase) => phase !== 'model' || board?.modelStarted);
}

async function requestPhase(phase: Phase): Promise<void> {
  await modelView.flush();

  if (state.board) phaseGate.request(phase, state.board, (actions) => void act(actions));
}

function backOut(): void {
  if (modelView.isAsking()) return modelView.stopAsking();

  if (phaseGate.isOpen()) return phaseGate.close();

  if (researchPanel.isOpen()) return researchPanel.close();

  if (detailPanel.isOpen()) return detailPanel.close();

  if (!helpPanel.hidden) return toggleHelp(false);

  if (state.pendingCut) return cancelCut();

  if (state.find) return closeFind();

  if (state.selectedNodeIds.length) {
    state.selectedNodeIds = [];
    renderInteraction();
  }
}

function requestCut(idea: Idea, to: HoldingPlace): void {
  const board = state.board!;

  const dependentIds = board.links
    .filter((link) => link.kind === 'buildsOn' && link.to === idea.id)
    .map((link) => link.from)
    .filter((dependentId) => ideaById(dependentId)?.place === 'board');

  if (dependentIds.length === 0) return moveIdea(idea, to);
  state.pendingCut = { ideaId: idea.id, to, dependentIds };
  renderInteraction();
}

function confirmCut(): void {
  const pendingCut = state.pendingCut;

  if (!pendingCut) return;
  state.pendingCut = null;
  state.hoveredNodeId = null;
  const idea = ideaById(pendingCut.ideaId);

  if (idea) moveIdea(idea, pendingCut.to);
  else renderInteraction();
}

function cancelCut(): void {
  state.pendingCut = null;
  renderInteraction();
}

function moveIdea(idea: Idea, to: HoldingPlace): void {
  if (state.hoveredNodeId === idea.id) state.hoveredNodeId = null;
  act([{ type: 'move', idea: idea.id, to }], `${idea.label} ${movedMessages[to]}`);
}

function pullIn(idea: Idea): void {
  state.hoveredArrivalId = null;
  act([{ type: 'move', idea: idea.id, to: 'board' }], `${idea.label} is pulled in`);
}

function restore(idea: Idea): void {
  state.hoveredRowId = null;
  act([{ type: 'move', idea: idea.id, to: 'board' }], `${idea.label} is back on the board`);
}

/** Takes an idea off the board altogether, with its links: not parked, not out of scope. Undo brings it back. */
function deleteIdea(idea: Idea): void {
  if (state.hoveredNodeId === idea.id) state.hoveredNodeId = null;
  state.selectedNodeIds = state.selectedNodeIds.filter((nodeId) => nodeId !== idea.id);
  act([{ type: 'removeIdea', idea: idea.id }], `${idea.label} deleted`);
}

function togglePin(idea: Idea): void {
  act([{ type: 'pin', idea: idea.id, pinned: !idea.pinned }], idea.pinned ? `${idea.label} is no longer pinned` : `${idea.label} is pinned as central`);
}

function answerProposedCut(idea: Idea, accept: boolean): void {
  act([{ type: 'answerProposedCut', idea: idea.id, accept }], accept ? `${idea.label} is out of scope` : `${idea.label} stays`);
}

function rename(idea: Idea): void {
  state.renaming = true;
  renderOverlays();
  graph.startRename(
    idea.id,
    (label) => {
      state.renaming = false;

      if (label !== idea.label) act([{ type: 'rename', idea: idea.id, label }], `Renamed to ${label}`);
      else renderBoard();
    },
    () => {
      state.renaming = false;
      renderBoard();
    },
  );
}

function mergeSelected(): void {
  const pair = selectedIdeas();

  if (pair.length !== 2) return;
  const [keep, absorb] = pair;

  if (!keep || !absorb) return;
  state.selectedNodeIds = [keep.id];
  act([{ type: 'merge', keep: keep.id, absorb: absorb.id }], `${absorb.label} merged into ${keep.label}`);
}

function undo(): void {
  sendUndo()
    .then(({ undone, keptIn, summaries }) => {
      if (!undone) showToast(sentenceOf(summaries.join('; ')), { error: true });
      else showToast(keptIn.length > 0 ? `Undone, except what changed since in ${keptIn.join(', ')}` : 'Undone');
    })
    .catch((error: Error) => showToast(error.message, { error: true }));
}

/** The history tells what happened from halfway a sentence; on screen it stands alone. */
function sentenceOf(summary: string): string {
  return summary.charAt(0).toUpperCase() + summary.slice(1);
}

async function act(actions: Action[], toastMessage?: string): Promise<void> {
  try {
    await sendActions(actions);

    if (toastMessage) showToast(toastMessage, { undo: true });
  } catch (error) {
    showToast(error instanceof Error ? error.message : String(error), { error: true });
    renderBoard();
  }
}

function setHoveredArrival(ideaId: string | null): void {
  state.hoveredArrivalId = ideaId;

  for (const pill of arrivalStrip.querySelectorAll<HTMLElement>('.arrival')) pill.classList.toggle('hovered', pill.dataset.ideaId === ideaId);
}

function setHoveredRow(ideaId: string | null): void {
  if (state.hoveredRowId === ideaId) return;
  state.hoveredRowId = ideaId;
  renderDecorations();

  for (const row of holdingPanel.querySelectorAll<HTMLElement>('.holding-row')) row.classList.toggle('hovered', row.dataset.ideaId === ideaId);
}

function scheduleHoverRelease(): void {
  clearTimeout(hoverReleaseTimer);
  hoverReleaseTimer = setTimeout(() => {
    state.hoveredNodeId = null;
    renderDecorations();
    renderOverlays();
  }, hoverReleaseMilliseconds);
}

function toggleHelp(open = helpPanel.hidden): void {
  helpPanel.hidden = !open;
}

// ——— Find ———

function buildFindBox() {
  const element = htmlElement(`<div class="find-box" role="search">${icon('search', 15)}<input type="text" aria-label="Find a balloon" /><span class="count"></span></div>`);
  const input = element.querySelector('input')!;
  const count = element.querySelector<HTMLElement>('.count')!;
  input.addEventListener('input', () => {
    if (!state.find) return;
    state.find = { query: input.value, matchIndex: 0 };

    if (!input.value) return closeFind();
    refreshFind();
  });
  input.addEventListener('keydown', (event) => {
    if (!state.find) return;
    const matches = findMatches();

    if (event.key === 'Escape') {
      event.preventDefault();
      closeFind();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const match = matches[state.find.matchIndex];
      state.find = null;

      if (match) state.selectedNodeIds = [match];
      input.blur();
      renderInteraction();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Tab') {
      event.preventDefault();
      const step = event.key === 'ArrowUp' || event.shiftKey ? -1 : 1;

      if (matches.length) state.find.matchIndex = (state.find.matchIndex + step + matches.length) % matches.length;
      refreshFind();
    }
  });
  input.addEventListener('blur', () => {
    if (state.find) closeFind();
  });

  const refreshFind = () => {
    const matches = findMatches();
    count.textContent = state.find?.query ? `${matches.length ? state.find.matchIndex + 1 : 0} of ${matches.length}` : '';
    renderDecorations();
  };

  return { element, input, refresh: refreshFind };
}

function openFind(firstCharacter: string): void {
  state.find = { query: firstCharacter, matchIndex: 0 };
  renderOverlays();
  findBox.input.value = firstCharacter;
  findBox.input.focus();
  findBox.refresh();
}

function closeFind(): void {
  state.find = null;
  findBox.input.value = '';
  findBox.input.blur();
  renderInteraction();
}

function findMatches(): string[] {
  const board = state.board;
  const query = state.find?.query.trim().toLowerCase();

  if (!board || !query) return [];

  const nodeIds = board.ideas
    .filter((idea) => idea.place === 'board' && idea.label.toLowerCase().includes(query))
    .map((idea) => nodeIdOfIdeaId(idea.id))
    .filter((nodeId): nodeId is string => nodeId !== null);

  return [...new Set(nodeIds)];
}

// ——— Changes arriving ———

function noteChanges(previous: LiveBoard | null, next: LiveBoard): void {
  if (!previous) return;
  const now = Date.now();
  const previousPlaces = new Map(previous.ideas.map((idea) => [idea.id, idea.place]));

  for (const idea of next.ideas) {
    const previousPlace = previousPlaces.get(idea.id);

    if (previousPlace === idea.place) continue;
    state.freshIdeas.set(idea.id, now + freshMilliseconds);

    if (previousPlace && isHoldingPlace(previousPlace)) state.risenLists.delete(previousPlace);

    if (isHoldingPlace(idea.place)) state.risenLists.set(idea.place, now + freshMilliseconds);
  }

  clearTimeout(freshTimer);
  freshTimer = setTimeout(() => {
    const later = Date.now();

    for (const [ideaId, until] of state.freshIdeas) if (until <= later) state.freshIdeas.delete(ideaId);

    for (const [place, until] of state.risenLists) if (until <= later) state.risenLists.delete(place);
    renderInteraction();
  }, freshMilliseconds + 50);
}

function dropStaleInteraction(board: LiveBoard): void {
  const onBoard = new Set(board.ideas.filter((idea) => idea.place === 'board').map((idea) => idea.id));
  state.selectedNodeIds = state.selectedNodeIds.filter((nodeId) => onBoard.has(nodeId));
  const visibleNodeIds = new Set(board.ideas.map((idea) => graph.nodeIdOfIdea(idea, board)).filter((nodeId) => nodeId !== null));

  if (state.hoveredNodeId && !visibleNodeIds.has(state.hoveredNodeId)) state.hoveredNodeId = null;

  if (state.pendingCut && !onBoard.has(state.pendingCut.ideaId)) state.pendingCut = null;

  if (state.hoveredRowId && !board.ideas.some((idea) => idea.id === state.hoveredRowId && idea.place !== 'board' && idea.place !== 'arrived')) {
    state.hoveredRowId = null;
  }

  if (state.hoveredArrivalId && !board.ideas.some((idea) => idea.id === state.hoveredArrivalId && idea.place === 'arrived')) {
    state.hoveredArrivalId = null;
  }
}

// ——— Toasts ———

function showToast(message: string, options: { undo?: boolean; error?: boolean } = {}): void {
  const toast = htmlElement(`<div class="toast${options.error ? ' error' : ''}" role="status">
    ${options.error ? '' : `<span class="check">${icon('check', 13, 2.6)}</span>`}
    <span class="toast-text">${escapeHtml(message)}</span>
    ${options.undo ? `<button type="button" class="undo-button">${icon('undo', 14)}Undo</button>${keyCap('Z')}` : ''}
    <span class="track"></span>
  </div>`);

  toast.querySelector('.undo-button')?.addEventListener('click', () => {
    toast.remove();
    undo();
  });
  toastStack.replaceChildren(toast);
  setTimeout(() => toast.remove(), toastMilliseconds);
}

// ——— Lookups ———

function ideaById(ideaId: string): Idea | undefined {
  return state.board?.ideas.find((idea) => idea.id === ideaId);
}

function ideaOfNode(nodeId: string): Idea | undefined {
  const ideaId = ideaIdOfNode(nodeId);

  return ideaId ? ideaById(ideaId) : undefined;
}

function nodeIdOfIdeaId(ideaId: string): string | null {
  const idea = ideaById(ideaId);

  return idea && state.board ? graph.nodeIdOfIdea(idea, state.board) : null;
}

function selectedIdeas(): Idea[] {
  return state.selectedNodeIds.map(ideaOfNode).filter((idea): idea is Idea => idea !== undefined);
}

function requireElement(id: string): HTMLElement {
  const element = document.getElementById(id);

  if (!element) throw new Error(`Missing #${id}`);

  return element;
}
