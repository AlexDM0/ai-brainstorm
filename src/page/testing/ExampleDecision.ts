import type { Decision, DecisionOption } from '../../shared/board.ts';

/** Decisions for the specs, with only what a spec names. */

export function exampleDecision(id: string, fields: Partial<Decision> = {}): Decision {
  return { id, title: id, kind: 'raised', state: 'open', sourceIdeaIds: [], whyItMatters: '', buildsOn: '', dependsOn: [], facts: [], options: [], position: '', positionOptionKey: null, flip: '', waitingOn: null, answer: null, claudeReply: null, outcome: null, assumptions: [], revision: 1, ...fields };
}

export function exampleOption(key: string, fields: Partial<DecisionOption> = {}): DecisionOption {
  return { key, label: key, author: 'claude', caseFor: '', caseAgainst: '', leadsTo: '', ...fields };
}
