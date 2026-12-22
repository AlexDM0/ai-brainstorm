import type { ChangedLine } from '../lib/source-lines/SourceLinesInterface.ts';

export type Author = 'owner' | 'claude';

export type ThemePreference = 'system' | 'light' | 'dark';

/** The owner's own settings, kept outside every board. */
export interface UserPreferences {
  theme: ThemePreference;
}

export type IdeaPlace = 'board' | 'arrived' | 'outOfScope' | 'parked';

export const holdingPlaces = ['outOfScope', 'parked'] as const;

export type HoldingPlace = (typeof holdingPlaces)[number];

export const placeTitles: Record<IdeaPlace, string> = {
  board:      'On the board',
  arrived:    'Possibilities',
  outOfScope: 'Out of scope',
  parked:     'Parked',
};

/** `from` builds on `to`; two ideas pull against each other; or two ideas are alternatives, one of which wins. */
export type LinkKind = 'buildsOn' | 'pullsAgainst' | 'alternativeTo';

export interface Idea {
  id:                string;
  label:             string;
  author:            Author;
  place:             IdeaPlace;
  pinned:            boolean;
  clusterId:         string | null;
  /** Set while Claude proposes to cut this idea and the owner has not answered yet. */
  proposedCutReason: string | null;
  /** Claude's objection, shown when the owner cuts an idea that others build on. */
  cutObjection:      string | null;
  previousLabel:     string | null;
  /** Position in the possibilities row, 1 on the left; only for ideas in it. */
  rank?:             number;
  /** The sentence the idea came from, shown in its detail area. */
  source?:           string;
  /** Why Claude raised it, for Claude's own ideas. */
  reason?:           string;
  revision:          number;
}

/** The possibilities row holds at most this many ideas: adding one means pulling in or dropping another. */
export const possibilitiesLimit = 10;

/** For "buildsOn", `from` builds on `to`. "pullsAgainst" has no direction. */
export interface Link {
  id:       string;
  kind:     LinkKind;
  from:     string;
  to:       string;
  revision: number;
}

export interface Cluster {
  id:       string;
  label:    string;
  folded:   boolean;
  revision: number;
}

/** In the order of the tabs. */
export const PHASES = ['explore', 'model', 'decide', 'plan'] as const;

export type Phase = (typeof PHASES)[number];

export const phaseTitles: Record<Phase, string> = { explore: 'Explore', model: 'Model', decide: 'Decide', plan: 'Plan' };

/** waiting: User said it, Claude has not modelled it yet. proposed: in the source, not kept or undone yet. */
export type SketchChangeState = 'waiting' | 'proposed' | 'kept' | 'undone';

/** Something said about a sketch, and what Claude made of it. */
export interface SketchChange {
  /** `M1`, `M2`, … across all sketches, never reused. */
  id:          string;
  /** User's words; null when Claude changed the sketch from the conversation in the chat. */
  said:        string | null;
  /** The model User had selected while saying it. */
  about:       string | null;
  state:       SketchChangeState;
  /** What Claude did, in one line. */
  result:      string | null;
  added:       ChangedLine[];
  removed:     ChangedLine[];
  /** The models in the sketch right before and after the change; absent in a change from an earlier version. */
  modelNames?: string[];
}

/** A named set of models, written as TypeScript-flavoured pseudocode. */
export interface Sketch {
  id:              string;
  name:            string;
  /** What other sketches write before the dot to refer to a model in this one: `LearningLoop` in `LearningLoop.Lesson`. */
  codeName:        string;
  source:          string;
  changes:         SketchChange[];
  revision:        number;
  /** The `editId`s of the last edits the server took in, so a sender that lost the answer knows its edit landed. */
  acceptedEditIds: string[];
}

/**
 * proposed: on Claude's list before deciding starts. open: waiting to be argued and answered. answered: User answered,
 * Claude has not settled it yet. waiting: a fact is being checked. toCheck: something it rested on was reopened.
 */
export type DecisionState = 'proposed' | 'open' | 'answered' | 'waiting' | 'toCheck' | 'decided' | 'dropped' | 'parked';

export type DecisionKind = 'redLine' | 'contested' | 'assumptions' | 'raised';

export const decisionKindTitles: Record<DecisionKind, string> = {
  redLine:     'Red line',
  contested:   'Contested',
  assumptions: 'Working assumptions',
  raised:      'Raised',
};

export interface DecisionOption {
  key:         string;
  label:       string;
  author:      Author;
  caseFor:     string;
  caseAgainst: string;
  leadsTo:     string;
}

export interface CheckedFact {
  text:     string;
  source:   string;
  verified: boolean;
}

export interface Assumption {
  text:      string;
  reason:    string;
  confirmed: boolean;
  pulledOut: boolean;
}

export interface DecisionAnswer {
  optionKey: string | null;
  text:      string | null;
}

/** What research and a decision share, since both name ideas by id. */
export interface NamesIdeas {
  /** The ideas it named before merges changed that, so an undo of a merge can give them back. */
  namesBeforeMerges?: string[];
}

export interface Decision extends NamesIdeas {
  /** `D1`, `D2`, … in the order raised, never reused; the working assumptions are `A`. */
  id:                string;
  title:             string;
  kind:              DecisionKind;
  state:             DecisionState;
  sourceIdeaIds:     string[];
  whyItMatters:      string;
  buildsOn:          string;
  dependsOn:         string[];
  facts:             CheckedFact[];
  options:           DecisionOption[];
  position:          string;
  positionOptionKey: string | null;
  flip:              string;
  /** Markup (usually an SVG mock-up) that shows what the point is about; drawn on the card. */
  illustration?:     string;
  waitingOn:         string | null;
  answer:            DecisionAnswer | null;
  claudeReply:       string | null;
  /** How it was settled, in one line: the reason the plan cites. */
  outcome:           string | null;
  /** An answer upstream may change this point; set until Claude updates it or confirms it still holds. */
  awaitingRecheck?:  string | null;
  assumptions:       Assumption[];
  revision:          number;
}

export type ResearchState = 'running' | 'done';

export type ReviewVerdict = 'holds' | 'corrected' | 'disputed';

/** A second, separate agent's check of research or of the plan. */
export interface Review {
  state:          'running' | 'done';
  verdict:        ReviewVerdict | null;
  notes:          string;
  /** For a review of the plan: the rewrite that takes in what it found is made, so a next one is not reviewed. */
  coversRewrite?: boolean;
}

export interface ResearchSource {
  title: string;
  url:   string;
}

/** A question Claude sent a background agent to research, and what came back. */
export interface Research extends NamesIdeas {
  /** `R1`, `R2`, … in the order asked, never reused. */
  id:          string;
  question:    string;
  /** A short label for the research node on the graph; the question is shown when there is none. */
  title?:      string;
  state:       ResearchState;
  askedBy:     Author;
  summary:     string;
  /** The full findings, in markdown. */
  body:        string;
  sources:     ResearchSource[];
  ideaIds:     string[];
  decisionIds: string[];
  review?:     Review | null;
  revision:    number;
}

/** A comment the owner pins to one part of the plan; it disappears once Claude has rewritten the plan for it. */
export interface PlanComment {
  /** `C1`, `C2`, … never reused. */
  id:         string;
  /** Position of the commented block among the plan's paragraphs, headings, list items and table rows. */
  blockIndex: number;
  /** The start of the commented block's text, so Claude can find it in the markdown. */
  excerpt:    string;
  text:       string;
  revision:   number;
}

export interface Plan {
  comments?:   PlanComment[];
  review?:     Review | null;
  markdown:    string;
  updatedNote: string | null;
  revision:    number;
}

/** A change edits the board; a request is the owner pressing a button that asks Claude to act, such as drafting the decisions. */
export type HistoryKind = 'change' | 'request';

export interface HistoryEntry {
  revision: number;
  actor:    Author;
  summary:  string;
  /** Absent in boards from before requests existed, which means a change. */
  kind?:    HistoryKind;
}

export interface Removal {
  kind:     'idea' | 'link' | 'cluster' | 'decision' | 'sketch';
  id:       string;
  revision: number;
}

/** An idea that was merged away, and the one that took its place. */
export interface MergedIdea {
  id:     string;
  keptId: string;
}

export interface Board {
  revision:              number;
  topic:                 string;
  phase:                 Phase;
  decisionsStarted:      boolean;
  /** User pressed "Draft the decisions" on the page; Claude sees it on its next turn and sends the list. */
  decisionListRequested: boolean;
  /** User pressed Go to Plan; Claude writes the plan and reports what it is doing in `planProgress`. */
  planRequested?:        boolean;
  /** What Claude is doing on the plan right now, shown with a spinner; null when it is done. */
  planProgress?:         string | null;
  focusDecisionId:       string | null;
  ideas:                 Idea[];
  links:                 Link[];
  clusters:              Cluster[];
  decisions:             Decision[];
  /** How many `D` ids were given out, so the id of a decision that is gone is never given out again. */
  decisionCount:         number;
  /** Modelling the data is optional: its tab shows only once User asked for it. */
  modelStarted:          boolean;
  sketches:              Sketch[];
  /** How many `M` ids were given out, so the id of a removed or undone change is never given out again. */
  sketchChangeCount:     number;
  plan:                  Plan | null;
  /** How many `C` ids were given out, so the id of a resolved comment is never given out again. */
  planCommentCount:      number;
  ending:                string | null;
  research:              Research[];
  history:               HistoryEntry[];
  removals:              Removal[];
  /** Ids of ideas and clusters whose removal is too long ago for `removals`, so they are never given out again. */
  forgottenIds?:         string[];
  mergedIdeas?:          MergedIdea[];
}

/** The parts of a decision Claude writes; every field is optional when updating. */
export interface DecisionContent {
  title?:          string;
  kind?:           DecisionKind;
  sources?:        Reference[];
  whyItMatters?:   string;
  buildsOn?:       string;
  dependsOn?:      string[];
  facts?:          CheckedFact[];
  options?:        (Omit<DecisionOption, 'author'> & { author?: Author })[];
  position?:       string;
  positionOption?: string | null;
  flip?:           string;
  illustration?:   string;
  waitingOn?:      string | null;
  claudeReply?:    string | null;
  assumptions?:    { text: string; reason?: string }[];
}

/** An idea, cluster or link is named by its id or, for convenience in hand-written requests, by its exact label. */
export type Reference = string;

/** The position alone would name another assumption once Claude moves or replaces them. */
export interface AssumptionReference {
  index: number;
  text:  string;
}

export type Action =
  | { type: 'setTopic'; topic: string }
  | {
      type:          'addIdea';
      label:         string;
      author?:       Author;
      place?:        'board' | 'arrived' | 'possible';
      buildsOn?:     Reference[];
      pullsAgainst?: Reference[];
      cluster?:      string;
      source?:       string;
      reason?:       string;
    }
  | { type: 'link'; from: Reference; to: Reference; kind?: LinkKind }
  | { type: 'rankPossibilities'; ideas: Reference[] }
  | { type: 'describeIdea'; idea: Reference; source?: string; reason?: string }
  | { type: 'unlink'; from: Reference; to: Reference }
  | { type: 'move'; idea: Reference; to: IdeaPlace }
  | { type: 'pin'; idea: Reference; pinned: boolean }
  | { type: 'rename'; idea: Reference; label: string }
  | { type: 'merge'; keep: Reference; absorb: Reference }
  | { type: 'proposeCut'; idea: Reference; reason: string }
  | { type: 'answerProposedCut'; idea: Reference; accept: boolean }
  | { type: 'setCutObjection'; idea: Reference; reason: string | null }
  | { type: 'cluster'; label: string; ideas: Reference[] }
  | { type: 'foldCluster'; cluster: Reference; folded: boolean }
  | { type: 'removeCluster'; cluster: Reference }
  | { type: 'removeIdea'; idea: Reference }
  | { type: 'setPhase'; phase: Phase }
  | { type: 'proposeDecisions'; decisions: DecisionContent[] }
  | ({ type: 'addDecision' } & DecisionContent)
  | ({ type: 'updateDecision'; decision: string; state?: DecisionState } & DecisionContent)
  | { type: 'dropDecision'; decision: string }
  | { type: 'removeDecision'; decision: string }
  | { type: 'confirmCurrent'; decisions: string[] }
  | { type: 'startDeciding' }
  | { type: 'requestDecisionList'; openPoints?: string[] }
  | { type: 'startModelling' }
  | { type: 'addSketch'; name?: string; source?: string }
  | { type: 'renameSketch'; sketch: Reference; name: string }
  | { type: 'duplicateSketch'; sketch: Reference }
  | { type: 'removeSketch'; sketch: Reference }
  /**
   * `follows` holds the ids of the edits sent before this one that may have landed since `basedOn`; with it, the edit is merged with what landed since.
   * `replaces` holds the same ids for an edit that is not merged. Once an edit landed, the edits that it names are refused.
   */
  | { type: 'editSketch'; sketch: Reference; source: string; basedOn: number; editId?: string; follows?: string[]; replaces?: string[] }
  | { type: 'sayAboutSketch'; sketch: Reference; said: string; about?: string | null }
  | { type: 'proposeSketchChange'; sketch: Reference; source: string; basedOn: number; result: string; change?: string }
  | { type: 'keepSketchChange'; change: string }
  | { type: 'undoSketchChange'; change: string }
  | { type: 'requestPlan' }
  | { type: 'setPlanProgress'; step: string | null }
  | { type: 'commentOnPlan'; blockIndex: number; excerpt: string; text: string }
  | { type: 'resolvePlanComment'; comment: string }
  | { type: 'focusDecision'; decision: string }
  | { type: 'answerDecision'; decision: string; option?: string | null; text?: string | null }
  | { type: 'decide'; decision: string; outcome: string; option?: string | null }
  | { type: 'parkDecision'; decision: string }
  | { type: 'reopenDecision'; decision: string }
  | { type: 'confirmAssumptions'; assumptions: AssumptionReference[] }
  | ({ type: 'pullOutAssumption' } & AssumptionReference)
  | { type: 'setPlan'; markdown: string; updatedNote?: string | null }
  | { type: 'endSession'; choice: string }
  | { type: 'requestResearch'; idea?: Reference; question: string }
  | { type: 'addResearch'; question: string; title?: string; ideas?: Reference[]; decisions?: string[] }
  | { type: 'completeResearch'; research: string; summary: string; title?: string; body?: string; sources?: ResearchSource[] }
  | { type: 'attachResearch'; research: string; ideas?: Reference[]; decisions?: string[] }
  | { type: 'startReview'; target: string }
  | { type: 'completeReview'; target: string; verdict: ReviewVerdict; notes?: string };

export interface ChangesSince {
  revision:  number;
  since:     number;
  history:   HistoryEntry[];
  ideas:     Idea[];
  links:     Link[];
  clusters:  Cluster[];
  decisions: Decision[];
  sketches:  Sketch[];
  phase:     Phase;
  plan:      Plan | null;
  ending:    string | null;
  research:  Research[];
  removals:  Removal[];
}

/** The changes as the API sends them. A watcher tells by `opened` what was on the board before the server started. */
export interface ServedChanges extends ChangesSince {
  /** `at` is in milliseconds since 1970. */
  opened: { boardFile: string; revision: number; at: number };
}

export function emptyBoard(topic: string): Board {
  return normalizeBoard({ revision: 0, topic });
}

/** Fills the fields that a board lacks. */
export function normalizeBoard(given: Partial<Board> & { revision: number; topic: string }): Board {
  return {
    phase:                 'explore',
    decisionsStarted:      false,
    decisionListRequested: false,
    focusDecisionId:       null,
    links:                 [],
    clusters:              [],
    decisions:             [],
    decisionCount:         0,
    modelStarted:          false,
    sketchChangeCount:     0,
    plan:                  null,
    planCommentCount:      0,
    ending:                null,
    research:              [],
    history:               [],
    removals:              [],
    ...given,
    sketches:              given.sketches ?? [],
    ideas:                 given.ideas ?? [],
  };
}

export interface DecisionProgress {
  handled: number;
  raised:  number;
}

export interface ActionResult {
  revision:  number;
  summaries: string[];
}

/** `undone` is false when everything the action did has changed since, so that nothing was taken back. */
export interface UndoResult extends ActionResult {
  undone: boolean;
  /** The names of the ideas, links, clusters, decisions and sketches where part of the action stayed, because of what changed since. */
  keptIn: string[];
}

export function isHoldingPlace(place: IdeaPlace): place is HoldingPlace {
  return holdingPlaces.some((holdingPlace) => holdingPlace === place);
}

/** Decided or dropped over every point raised; a parked point counts in neither. */
export function decisionProgress(decisions: Decision[]): DecisionProgress {
  const counted = decisions.filter((decision) => decision.state !== 'parked' && decision.state !== 'proposed');

  return {
    handled: counted.filter((decision) => decision.state === 'decided' || decision.state === 'dropped').length,
    raised:  counted.length,
  };
}
