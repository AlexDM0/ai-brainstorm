import { type Phase, phaseTitles } from '../shared/board.ts';
import { icon, keyCap, partOf } from './markup.ts';

type KeyRow = [keys: string[], meaning: string];

type KeySection = [title: string, rows: KeyRow[]];

const SECTIONS: Record<Phase, KeySection[]> = {
  explore: [
    ['On a balloon', [[['D'], 'Out of scope'], [['A'], 'Park'], [['X'], 'Delete from the board'], [['C'], 'Pin as central'], [['E'], 'Rename'], [['G'], 'Merge the selected'], [['F'], 'Fold or open a cluster']]],
    ['Claude’s proposals', [[['T'], 'Pull a possibility in'], [['D'], 'Accept a cut'], [['V'], 'Keep'], [['R'], 'Restore from a list']]],
    ['Graph', [[['Type'], 'Find a balloon'], [['Shift'], 'Click to select two'], [['W'], 'Fit to view'], [['Q'], 'Open or fold the lists'], [['Z'], 'Undo']]],
  ],
  model:  [['Modelling', [[['Tab'], 'Indent the code'], [['Shift', 'Tab'], 'Take the indent off'], [['⌘', 'Enter'], 'Model what is said'], [['Esc'], 'Leave a field'], [['Z'], 'Undo, outside a field']]]],
  decide: [['Deciding', [[['Click'], 'Choose an option, again to undo'], [['Tab'], 'Type your remark or answer'], [['Enter'], 'Next: send and go on'], [['Shift', 'Enter'], 'New line in the remark'], [['Z'], 'Undo, outside a field']]]],
  plan:   [['The plan', [[['+'], 'Comment on the part under the pointer'], [['Enter'], 'Send the comment'], [['Click'], 'Open a #D or #R citation'], [['Z'], 'Undo, outside a field']]]],
};

function everywhere(phases: Phase[]): KeySection {
  return ['Everywhere', [[phases.map((_, index) => String(index + 1)), phases.map((phase) => phaseTitles[phase]).join(', ')], [['Esc'], 'Back out'], [['?'], 'These keys']]];
}

function sectionMarkup([title, rows]: KeySection): string {
  return `<section><h3>${title}</h3><dl>${rows.map(([keys, meaning]) => `<dt>${keys.map(keyCap).join(' ')}</dt><dd>${meaning}</dd>`).join('')}</dl></section>`;
}

/** The keys panel lists only the keys of the page in view, so `?` always answers for what is on screen. */
export class HelpPanel {
  private shownPhases = '';

  constructor(private readonly panel: HTMLElement) {}

  isOpen(): boolean {
    return !this.panel.hidden;
  }

  toggle(opens = this.panel.hidden): void {
    this.panel.hidden = !opens;
  }

  render(phase: Phase, phases: Phase[]): void {
    const wanted = [phase, ...phases].join();

    if (this.shownPhases === wanted) return;
    this.shownPhases = wanted;
    this.panel.innerHTML = `<header><h2>Keys · ${phaseTitles[phase]}</h2><button type="button" class="close-button" aria-label="Close">${icon('close', 16)}</button></header>
  <div class="help-columns">${[...SECTIONS[phase], everywhere(phases)].map(sectionMarkup).join('')}</div>`;
    partOf(this.panel, '.close-button').addEventListener('click', () => this.toggle(false));
  }
}
