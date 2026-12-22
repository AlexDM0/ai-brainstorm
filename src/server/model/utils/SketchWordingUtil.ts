import { onOneLine } from '../../transaction/OnOneLine.ts';
import type { SketchEvent, SketchRefusal } from '../@types/SketchActionTypes.ts';

function eventSentence(event: SketchEvent): string {
  switch (event.kind) {
    case 'modellingRequested': return 'asked Claude to model the data';

    case 'modellingStarted': return 'started the Model step';

    case 'modellingReopened': return 'moved the session to Model';

    case 'sketchAdded': return `added the sketch "${event.name}" (sketch id ${event.id})`;

    case 'sketchRenamed': {
      const codeNameNote = event.codeNameIsKept ? `; references still say ${event.codeName}` : `; references say ${event.codeName}`;

      return `renamed the sketch "${event.from}" to "${event.to}"${codeNameNote}`;
    }

    case 'sketchDuplicated': return `duplicated the sketch "${event.name}" as "${event.copyName}" (sketch id ${event.copyId})`;

    case 'sketchRemoved': return `removed the sketch "${event.name}"`;

    case 'sketchEdited': return `edited the sketch "${event.name}"`;

    case 'changeAsked': {
      const selectedModel = event.about === null ? '' : `, with the model ${event.about} selected`;

      return `said ${event.change} about the sketch "${event.name}" (sketch id ${event.sketchId})${selectedModel}: "${onOneLine(event.said)}"`;
    }

    case 'changeProposed': return `proposed ${event.change} in the sketch "${event.name}": ${event.result}${event.isMerged ? ' (merged with what changed meanwhile)' : ''}`;

    case 'changeKept': return `kept ${event.change} in the sketch "${event.name}"`;

    case 'changeUndone': {
      const stays = event.modelsThatStay.length === 1 ? 'stays, since it' : 'stay, since they';
      const staysNote = event.modelsThatStay.length === 0 ? '' : `; ${event.modelsThatStay.join(', ')} ${stays} changed after ${event.change}`;

      return `undid ${event.change} in the sketch "${event.name}"${staysNote}`;
    }
  }
}

function refusalSentence(refusal: SketchRefusal): string {
  switch (refusal.reason) {
    case 'textMissing': return `"${refusal.field}" must be a text`;

    case 'textEmpty': return `"${refusal.field}" must be a non-empty text`;

    case 'revisionInvalid': return `"basedOn" must be the sketch's revision, a whole number up to the board's revision ${refusal.revision}`;

    case 'revisionStale':
      return `The sketch "${refusal.name}" is at revision ${refusal.revision}, newer than basedOn ${refusal.basedOn}: read it again and send the change on top of that`;

    case 'editReplaced': return `A later edit of the sketch "${refusal.name}" landed already and took the place of this one: read it again`;

    case 'modellingNotStarted': return 'The Model step has not started; send startModelling first';

    case 'sketchUnknown': return `No sketch matches "${refusal.reference}"`;

    case 'sketchAmbiguous': return `More than one sketch is named "${refusal.reference}"; use an id: ${refusal.ids.join(', ')}`;

    case 'changeUnknown': return `No sketch change ${refusal.change}`;

    case 'changeInOtherSketch': return `${refusal.change} is not about the sketch "${refusal.name}"`;

    case 'changeNotWaiting': return `${refusal.change} is not waiting for an answer; leave "change" out to propose a new one`;

    case 'changeNotProposed': return `${refusal.change} is not a proposed change`;

    case 'nothingChanged': return `The source is the same as what the sketch "${refusal.name}" already holds`;
  }
}

/** Words what sketch actions did and why they were refused, for the history and the API's answers. */
export const SketchWordingUtil = { eventSentence, refusalSentence } as const;
