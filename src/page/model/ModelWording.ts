import type { Fix, IssueReason } from '../../lib/model-language/ModelLanguageInterface.ts';
import type { SketchChange } from '../../shared/board.ts';
import type { Difference } from './ChangeDifferences.ts';
import type { LineNote } from './MarkedLines.ts';

const BOARD_IS_AWAY = 'The board does not answer. Code and names typed here stay, and are sent once it does.';

function count(amount: number, word: string): string {
  return `${amount} ${word}${amount === 1 ? '' : 's'}`;
}

function toFix(errorCount: number): string {
  return `${errorCount} to fix`;
}

function status(errorCount: number): string {
  return errorCount > 0 ? toFix(errorCount) : 'Reads well';
}

function issue(reason: IssueReason): string {
  switch (reason.kind) {
    case 'unexpectedText': return `Unexpected ${reason.text}`;
    case 'startsWithoutKeyword': return 'Start with interface or type';
    case 'closesNothing': return `${reason.bracket} closes nothing`;
    case 'neverClosed': return `${reason.bracket} is never closed`;
    case 'quoteNeverClosed': return 'The quote is never closed';
    case 'nestedTooDeep': return 'Nested too deep to read';
    case 'missingModelName': return `Name missing after ${reason.after}`;
    case 'missingEquals': return `Missing = after ${reason.model}`;
    case 'missingBrace': return `Missing { after ${reason.model}`;
    case 'missingColon': return `Missing : after ${reason.after}`;
    case 'missingType': return `Type missing after ${reason.after}`;
    case 'missingReferencedModel': return `Model missing after ${reason.codeName}.`;
    case 'repeatedModel': return `${reason.model} is modelled twice`;
    case 'repeatedField': return `${reason.field} is already in ${reason.model ?? 'this model'}`;
    case 'unknownType': return `Unknown type ${reason.name}`;
    case 'notModelledYet': return `${reason.name} is not modelled yet`;
    case 'modelledElsewhere': return reason.homes.length === 1 && reason.homes[0] ? `${reason.name} is in ${reason.homes[0].name}` : 'Which one?';
    case 'unknownSketch': return `No sketch called ${reason.codeName}`;
    case 'notInSketch': return `${reason.name} is not in ${reason.sketch.name}`;
  }
}

/** One of several sketches is called by its name; the only one needs no name beside a note that already gives it. */
function fix(purpose: Fix, reason: IssueReason): string {
  switch (purpose.kind) {
    case 'addColon': return 'Add :';
    case 'addEquals': return 'Add =';
    case 'removeEquals': return 'Remove =';
    case 'closeBrace': return 'Add }';
    case 'useType': return `Use ${purpose.name}`;
    case 'useSketch': return reason.kind === 'modelledElsewhere' && reason.homes.length > 1 ? purpose.sketch.name : 'Use it';
    case 'addModel': return `Add ${purpose.name}`;
  }
}

function lineNote(note: LineNote): string {
  switch (note.kind) {
    case 'said': return 'Said';
    case 'issue': return issue(note.issue.reason);
    case 'proposed': return 'Claude, not kept yet';
    case 'open': return 'Open, goes to Decide';
    case 'from': return `From ${note.home.name}`;
    case 'usedIn': return `Used in ${note.sketchNames.join(', ')}`;
  }
}

function changeResult(change: SketchChange): string {
  if (change.state === 'undone') return 'Undone';

  if (change.state === 'waiting') return 'Modelling this';

  return change.result ?? '';
}

function difference({ modelName, text, fieldCount }: Difference): string {
  if (text === null) return `${modelName ?? ''} · ${count(fieldCount, 'field')}`;

  return modelName ? `${modelName}.${text}` : text;
}

function openPointSummary(openPointCount: number, decidingHasStarted: boolean): string {
  if (openPointCount === 0) return 'No open points';

  if (decidingHasStarted) return count(openPointCount, 'open point');

  return openPointCount === 1 ? '1 open point becomes a decision' : `${openPointCount} open points become decisions`;
}

function openPointsTitle(sketchNames: string[]): string {
  return sketchNames.length === 1 ? `Open points in ${sketchNames[0]}` : `Open points in ${sketchNames.length} sketches`;
}

/** How a request to Claude names an open point. */
function openPointReference(sketchName: string, path: string): string {
  return `${sketchName} · ${path}`;
}

function draftButton(openPointCount: number): string {
  return openPointCount === 0 ? 'Draft the decisions' : `Draft ${count(openPointCount, 'decision')}`;
}

function sketchSummary(modelCount: number, openPointCount: number, usedSketchNames: string[]): string {
  return [count(modelCount, 'model'), openPointCount > 0 ? `${openPointCount} open` : '', usedSketchNames.length > 0 ? `uses ${usedSketchNames.join(', ')}` : ''].filter(Boolean).join(' · ');
}

/** The texts of the Model step that vary with what the sketches hold, and the one for a board that does not answer. */
export const ModelWording = {
  BOARD_IS_AWAY, count, toFix, status, issue, fix, lineNote, changeResult, difference, openPointSummary, openPointsTitle, openPointReference, draftButton, sketchSummary,
} as const;
