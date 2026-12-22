import { applyFix } from '../../lib/model-language/ModelLanguageInterface.ts';
import type { Action, ActionResult } from '../../shared/board.ts';
import { ActionRefusedError, type LiveBoard, readBoard, sendActions } from '../api.ts';
import { htmlElement } from '../markup.ts';
import { changeLineMarkup } from './ChangeMarkup.ts';
import { ChangesPanel } from './ChangesPanel.ts';
import { CodeEditor } from './CodeEditor.ts';
import { CompareView } from './CompareView.ts';
import { lineMarkup } from './LineMarkup.ts';
import { type MarkedLine, markedLines } from './MarkedLines.ts';
import { ModelMap } from './ModelMap.ts';
import { ModelWording } from './ModelWording.ts';
import { OpenPointChecklist } from './OpenPointChecklist.ts';
import { renderChildren } from './RenderChildren.ts';
import { SaidField } from './SaidField.ts';
import { SketchDrafts } from './SketchDrafts.ts';
import { SketchList } from './SketchList.ts';
import { SketchNameField } from './SketchNameField.ts';
import { SketchNames } from './SketchNames.ts';
import { type SketchReading, sketchReadings } from './SketchReadings.ts';

const TYPING_PAUSE_MILLISECONDS = 500;

type Mode = 'code' | 'map';

interface ModelViewOptions {
  container: HTMLElement;
  showFailure(message: string): void;
}

/** The Model step: which sketch is open and how it is shown, and what each button of the step does. */
export class ModelView {
  private board:                 LiveBoard | null = null;
  private readings:              SketchReading[] = [];
  private lines:                 MarkedLine[] = [];
  private openSketchId:          string | null = null;
  private selectedModelName:     string | null = null;
  private mode:                  Mode = 'code';
  private isComparing = false;
  /** The sketches from before User asked for a new one; the first other sketch to arrive is that one. */
  private sketchIdsBeforeAdding: Set<string> | null = null;

  private readonly workspace: HTMLElement;
  private readonly centre:    HTMLElement;
  private readonly status:    HTMLElement;
  private readonly mapField:  HTMLElement;
  private readonly mapChange: HTMLElement;
  private readonly sketchList = new SketchList();
  private readonly changesPanel = new ChangesPanel();
  private readonly compareView = new CompareView();
  private readonly map = new ModelMap();
  private readonly editor:    CodeEditor;
  private readonly nameField: SketchNameField;
  private readonly saidField: SaidField;
  private readonly checklist: OpenPointChecklist;
  private readonly drafts:    SketchDrafts;
  private readonly names:     SketchNames;

  private readonly buttonActions = new Map<string, (button: HTMLElement) => void>([
    ['openSketch', (button) => this.openSketch(button.dataset.sketch ?? '')],
    ['openReference', (button) => this.openModelInCode(button.dataset.sketch ?? '', button.dataset.model ?? '')],
    ['openGuest', (button) => this.openSketch(button.dataset.sketch ?? '', button.dataset.model)],
    ['showModel', (button) => this.showModel(button.dataset.model ?? '')],
    ['selectModel', (button) => this.selectModel(button.dataset.model ?? '')],
    ['editModel', (button) => this.openModelInCode(this.openSketchId ?? '', button.dataset.model ?? '')],
    ['addModel', () => this.addModel()],
    ['addSketch', () => void this.addSketch({ type: 'addSketch' })],
    ['duplicateSketch', () => void this.addSketch({ type: 'duplicateSketch', sketch: this.openSketchId ?? '' })],
    ['applyFix', (button) => this.applyFix(this.editor.lineOf(button), Number(button.dataset.fix))],
    ['modelLine', (button) => void this.modelLine(this.editor.lineOf(button))],
    ['keepChange', (button) => void this.perform([{ type: 'keepSketchChange', change: button.dataset.change ?? '' }])],
    ['undoChange', (button) => void this.perform([{ type: 'undoSketchChange', change: button.dataset.change ?? '' }])],
    ['showCode', () => this.showMode('code')],
    ['showMap', () => this.showMode('map')],
    ['compare', () => this.compare(true)],
    ['closeCompare', () => this.compare(false)],
    ['draftDecisions', () => void this.draftDecisions()],
    ['goToDecide', () => void this.send([{ type: 'setPhase', phase: 'decide' }])],
  ]);

  constructor(private readonly options: ModelViewOptions) {
    this.drafts = new SketchDrafts({
      server: { send: sendActions, readBoard },
      whenTypingPauses(flush) {
        const timer = setTimeout(flush, TYPING_PAUSE_MILLISECONDS);

        return () => clearTimeout(timer);
      },
      onMerged: (sketchId, text) => {
        if (this.editor.isShowing(sketchId)) this.editor.replaceText(text);
        this.render();
      },
      onFailure: (cause) => this.fail(cause),
    });
    this.editor = new CodeEditor({
      onType: (sketchId, text) => {
        this.drafts.write(sketchId, text);
        this.render();
      },
      onComposing: (sketchId, composing) => this.drafts.setComposing(sketchId, composing),
      onLeave:     () => void this.flush(),
    });
    this.names = new SketchNames({
      rename:    (sketchId, name) => this.sendName(sketchId, name),
      onFailure: (cause) => {
        this.fail(cause);
        this.render();
      },
    });
    this.nameField = new SketchNameField((sketchId, name) => this.names.rename(sketchId, name));
    this.saidField = new SaidField({
      onSay: (sketchId, said) => this.perform([{ type: 'sayAboutSketch', sketch: sketchId, said, about: this.mode === 'map' ? this.selectedModelName : null }], sketchId),
    });
    this.checklist = new OpenPointChecklist((openPoints) => void this.send([{ type: 'requestDecisionList', openPoints }]));

    this.workspace = htmlElement('<div class="model-workspace"></div>');
    this.centre = htmlElement('<section class="model-card sketch-card" aria-label="Sketch"></section>');
    this.status = htmlElement('<span class="sketch-status" role="status"></span>');
    this.mapField = htmlElement('<div class="map-field"></div>');
    this.mapChange = htmlElement('<div class="map-change"></div>');
    this.mapField.append(this.mapChange);
    const header = htmlElement('<header class="sketch-header"></header>');

    const modeButtons = htmlElement(`<span class="mode-control" role="group" aria-label="View">
      <button type="button" data-action="showCode">Code</button><button type="button" data-action="showMap">Map</button>
    </span>`);

    header.append(this.nameField.element, this.status, modeButtons, htmlElement('<button type="button" class="button" data-action="duplicateSketch">Duplicate</button>'));
    this.centre.append(header, this.editor.element, this.map.element, this.mapField);
    this.workspace.append(this.sketchList.element, this.centre, this.changesPanel.element);
    options.container.append(this.workspace, this.compareView.element);

    options.container.addEventListener('click', (event) => {
      const button = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-action]') : null;

      if (button) this.buttonActions.get(button.dataset.action ?? '')?.(button);
    });
    window.addEventListener('pagehide', () => this.sendBeforeClosing());
  }

  receive(board: LiveBoard): void {
    const wasVisible = !this.options.container.hidden;
    const isVisible = board.phase === 'model';
    this.board = board;
    this.options.container.hidden = !isVisible;
    this.drafts.receive(board);
    this.names.receive(board);
    const added = this.arrivedSketchId(board);

    if (added) this.showSketch(added);
    this.render();

    if (added) this.nameField.selectAll();

    if (wasVisible && !isVisible) void this.flush();
  }

  /** Sends every unsent word; false when that failed, which is then on screen. */
  async flush(): Promise<boolean> {
    try {
      await this.names.areSent();
      await this.drafts.flushAll();

      return true;
    } catch (error) {
      this.fail(error);

      return false;
    }
  }

  /** Asks Claude for the decisions, after User has chosen which open points of the sketches go along. */
  async draftDecisions(): Promise<void> {
    if (!(await this.flush())) return;
    this.read();

    if (this.readings.some(({ parsed }) => parsed.openPoints.length > 0)) this.checklist.open(this.readings);
    else await this.send([{ type: 'requestDecisionList' }]);
  }

  isAsking(): boolean {
    return this.checklist.isOpen();
  }

  stopAsking(): void {
    this.checklist.close();
  }

  // ——— Rendering ———

  private read(): void {
    this.readings = sketchReadings((this.board?.sketches ?? []).map((sketch) => ({ ...sketch, source: this.drafts.textOf(sketch) })));
  }

  private render(): void {
    const board = this.board;

    if (!board) return;

    if (this.options.container.hidden || this.isComparing || this.mode !== 'code') this.editor.finishWord();
    this.read();

    if (this.checklist.isOpen()) {
      if (board.decisionListRequested || board.decisionsStarted) this.checklist.close();
      else this.checklist.show(this.readings);
    }

    if (this.options.container.hidden) return;
    const open = this.readings.find(({ sketch }) => sketch.id === this.openSketchId) ?? this.readings[0];
    this.openSketchId = open?.sketch.id ?? null;

    if (!open?.parsed.models.some((model) => model.name === this.selectedModelName)) this.selectedModelName = null;
    const draftAction = draftActionMarkup(board);
    const showsCompare = this.isComparing && open !== undefined;
    this.workspace.hidden = showsCompare;
    this.compareView.element.hidden = !showsCompare;
    this.workspace.dataset.mode = this.mode;
    this.centre.hidden = !open;
    this.changesPanel.element.hidden = !open || this.mode === 'map';
    this.sketchList.render({
      readings:           this.readings,
      openSketchId:       this.openSketchId,
      selectedModelName:  this.mode === 'map' ? this.selectedModelName : null,
      decidingHasStarted: board.decisionsStarted,
      draftAction,
    });

    if (!open) return;
    this.compareView.render(showsCompare ? this.readings : [], open.sketch.name, draftAction);
    this.renderSketch(open);
  }

  private renderSketch(open: SketchReading): void {
    const { sketch, errorCount } = open;
    this.lines = markedLines(open, this.readings);
    this.nameField.show(sketch.id, this.names.nameOf(sketch));
    const status = ModelWording.status(errorCount);

    if (this.status.textContent !== status) this.status.textContent = status;
    this.status.classList.toggle('to-fix', errorCount > 0);

    for (const button of this.centre.querySelectorAll<HTMLElement>('.mode-control button')) button.setAttribute('aria-pressed', String(button.dataset.action === (this.mode === 'code' ? 'showCode' : 'showMap')));
    this.editor.element.hidden = this.mode !== 'code';
    this.map.element.hidden = this.mode !== 'map';
    this.mapField.hidden = this.mode !== 'map';

    const opensOtherSketch = !this.editor.isShowing(sketch.id);

    if (opensOtherSketch) this.editor.open(sketch.id, sketch.source);
    this.editor.describeAs(sketch.name);
    this.editor.renderLines(this.lines.map(lineMarkup));

    if (opensOtherSketch) this.editor.restoreViewpoint();
    this.changesPanel.render(open);

    if (this.mode === 'map') {
      this.map.render(open, this.readings, this.lines, this.selectedModelName);
      const unsettled = sketch.changes.filter((change) => change.state === 'proposed' || change.state === 'waiting').at(-1);
      renderChildren(this.mapChange, unsettled ? [changeLineMarkup(unsettled)] : []);
    }

    const fieldSlot = this.mode === 'map' ? this.mapField : this.changesPanel.fieldSlot;

    if (this.saidField.element.parentElement !== fieldSlot) fieldSlot.append(this.saidField.element);
    this.saidField.show(sketch.id, sketch.name, this.mode === 'map' ? this.selectedModelName : null);
  }

  // ——— Moving about ———

  private showSketch(sketchId: string, modelName: string | null = null): void {
    if (sketchId !== this.openSketchId) this.map.zoomToFit();
    this.openSketchId = sketchId;
    this.selectedModelName = modelName;
    this.isComparing = false;
  }

  private openSketch(sketchId: string, modelName: string | null = null): void {
    void this.flush();
    this.showSketch(sketchId, modelName);
    this.render();
  }

  private openModelInCode(sketchId: string, modelName: string): void {
    this.mode = 'code';
    this.openSketch(sketchId, modelName);
    this.jumpToModel(modelName);
  }

  private jumpToModel(modelName: string): void {
    const open = this.readings.find(({ sketch }) => sketch.id === this.openSketchId);
    const model = open?.parsed.models.find((candidate) => candidate.name === modelName);

    if (model) this.editor.jumpToLine(model.line);
  }

  private showModel(modelName: string): void {
    if (this.mode === 'code') {
      this.jumpToModel(modelName);

      return;
    }

    this.selectedModelName = modelName;
    this.render();
    this.map.showCard(modelName);
  }

  private selectModel(modelName: string): void {
    this.selectedModelName = this.selectedModelName === modelName ? null : modelName;
    this.render();
  }

  private showMode(mode: Mode): void {
    this.mode = mode;
    this.render();
  }

  private compare(isComparing: boolean): void {
    this.isComparing = isComparing;
    this.render();
  }

  // ——— Changing sketches ———

  private changeText(text: string): void {
    this.withOpenSketch((sketchId) => {
      this.drafts.write(sketchId, text);
      this.editor.replaceText(text);
      this.render();
    });
  }

  private openText(): string {
    return this.readings.find(({ sketch }) => sketch.id === this.openSketchId)?.sketch.source ?? '';
  }

  private applyFix(line: number, fixIndex: number): void {
    const note = this.lines[line]?.note;
    const fix = note?.kind === 'issue' ? note.issue.fixes[fixIndex] : undefined;

    if (!fix) return;
    this.editor.focus();
    this.changeText(applyFix(this.openText(), fix));
  }

  /** Takes a sentence out of the code and says it about the sketch instead. */
  private async modelLine(line: number): Promise<void> {
    const sketchId = this.openSketchId;
    const textLines = this.openText().split('\n');
    const said = textLines[line]?.trim();

    if (!sketchId || !said) return;
    const open = this.readings.find(({ sketch }) => sketch.id === sketchId);
    const around = open?.parsed.models.find((model) => line > model.line && line <= model.endLine);
    this.changeText(textLines.filter((_, index) => index !== line).join('\n'));

    if (!(await this.perform([{ type: 'sayAboutSketch', sketch: sketchId, said, about: around?.name ?? null }], sketchId))) this.saidField.putBack(sketchId, said);
  }

  /** A new name is written into the sketches that refer to this one, so their unsent text goes first. */
  private async sendName(sketchId: string, name: string): Promise<ActionResult | null> {
    await this.drafts.flushAll();

    return this.drafts.flush(sketchId, [{ type: 'renameSketch', sketch: sketchId, name }]);
  }

  private addModel(): void {
    const taken = new Set(this.readings.find(({ sketch }) => sketch.id === this.openSketchId)?.parsed.models.map((model) => model.name));
    let name = 'NewModel';

    for (let suffix = 2; taken.has(name); suffix += 1) name = `NewModel${suffix}`;
    this.selectedModelName = name;
    this.changeText(`${this.openText().trimEnd()}\n\ninterface ${name} {\n  \n}`.trimStart());
    this.map.showCard(name);
  }

  private async addSketch(action: Action): Promise<void> {
    this.sketchIdsBeforeAdding = new Set(this.board?.sketches.map((sketch) => sketch.id));

    if (!(await this.send([action]))) this.sketchIdsBeforeAdding = null;
  }

  private arrivedSketchId(board: LiveBoard): string | null {
    const known = this.sketchIdsBeforeAdding;
    const added = known ? board.sketches.find((sketch) => !known.has(sketch.id)) : undefined;

    if (!added) return null;
    this.sketchIdsBeforeAdding = null;

    return added.id;
  }

  // ——— Reaching the board ———

  /** Sends actions on a sketch in one request with its unsent text. */
  private async perform(actions: Action[], sketchId = this.openSketchId): Promise<boolean> {
    if (!sketchId) return false;

    try {
      await this.drafts.flush(sketchId, actions);

      return true;
    } catch (error) {
      this.fail(error);
      this.render();

      return false;
    }
  }

  private async send(actions: Action[]): Promise<boolean> {
    if (!(await this.flush())) return false;

    try {
      await sendActions(actions);

      return true;
    } catch (error) {
      this.fail(error);

      return false;
    }
  }

  private sendBeforeClosing(): void {
    this.nameField.commit();
    const actions = [...this.drafts.unsentEdits(), ...this.names.unsentRenames()];

    if (actions.length > 0) void sendActions(actions, true).catch(() => {});
  }

  private fail(cause: unknown): void {
    this.options.showFailure(cause instanceof ActionRefusedError ? cause.message : ModelWording.BOARD_IS_AWAY);
  }

  private withOpenSketch(change: (sketchId: string) => void): void {
    if (this.openSketchId) change(this.openSketchId);
  }
}

function draftActionMarkup(board: LiveBoard): string {
  if (board.decisionsStarted) return '<button type="button" class="button" data-action="goToDecide" data-focus-key="goToDecide">Go to Decide</button>';

  if (board.decisionListRequested) return '<p class="drafting-note" role="status"><span class="spinner small" aria-hidden="true"></span>Claude is drafting the decisions</p>';

  return '<button type="button" class="button primary" data-action="draftDecisions" data-focus-key="draftDecisions">Draft the decisions</button>';
}
