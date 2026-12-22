import type { HoldingPlace, Idea } from '../../shared/board.ts';
import { NodeIdUtil } from './utils/NodeIdUtil.ts';

export type ExploreCommand =
  | { kind: 'confirmCut' }
  | { kind: 'undo' }
  | { kind: 'zoomIn' }
  | { kind: 'zoomOut' }
  | { kind: 'fitToView' }
  | { kind: 'toggleLists' }
  | { kind: 'restore'; idea: Idea }
  | { kind: 'pullIn'; idea: Idea }
  | { kind: 'move'; idea: Idea; to: HoldingPlace }
  | { kind: 'cut'; idea: Idea; to: HoldingPlace }
  | { kind: 'answerProposedCut'; idea: Idea; accepts: boolean }
  | { kind: 'remove'; idea: Idea }
  | { kind: 'togglePin'; idea: Idea }
  | { kind: 'rename'; idea: Idea }
  | { kind: 'fold'; clusterId: string; folded: boolean }
  | { kind: 'merge'; nodeIds: string[] }
  | { kind: 'find'; firstCharacter: string };

/** What a key can act on at the moment it is pressed. */
export interface KeySituation {
  isAskingAboutCut: boolean;
  buttonHasFocus:   boolean;
  hoveredNodeId:    string | null;
  /** The idea of the hovered balloon; none for a folded cluster or research. */
  hoveredIdea:      Idea | undefined;
  hoveredArrival:   Idea | undefined;
  hoveredRow:       Idea | undefined;
  selectedNodeIds:  string[];
}

/** Every shortcut sits under the left hand, so the right hand can stay on the mouse. */
const HOLDING_PLACE_OF_KEY = new Map<string, HoldingPlace>([['d', 'outOfScope'], ['a', 'parked']]);

/** What a key means here; null leaves it to the browser. */
export function exploreCommandFor(pressedKey: string, situation: KeySituation): ExploreCommand | null {
  const key = pressedKey.length === 1 ? pressedKey.toLowerCase() : pressedKey;

  if (key === 'Enter' && situation.buttonHasFocus) return null;

  if (situation.isAskingAboutCut) return key === 'Enter' ? { kind: 'confirmCut' } : null;

  return graphCommand(key, situation) ?? holdingCommand(key, situation) ?? balloonCommand(key, situation) ?? mergeCommand(key, situation.selectedNodeIds) ?? findCommand(pressedKey, situation);
}

function graphCommand(key: string, { hoveredNodeId }: KeySituation): ExploreCommand | null {
  if (key === 'z') return { kind: 'undo' };

  if (key === '+' || key === '=') return { kind: 'zoomIn' };

  if (key === '-') return { kind: 'zoomOut' };

  if (key === 'w' && !hoveredNodeId) return { kind: 'fitToView' };

  if (key === 'q' && !hoveredNodeId) return { kind: 'toggleLists' };

  return null;
}

/** A row of a holding list, or a possibility in its row under the graph. */
function holdingCommand(key: string, { hoveredArrival, hoveredRow }: KeySituation): ExploreCommand | null {
  if (hoveredRow && key === 'r') return { kind: 'restore', idea: hoveredRow };

  if (!hoveredArrival) return null;

  if (key === 't' || key === 'Enter') return { kind: 'pullIn', idea: hoveredArrival };
  const to = HOLDING_PLACE_OF_KEY.get(key);

  return to ? { kind: 'move', idea: hoveredArrival, to } : null;
}

function balloonCommand(key: string, { hoveredNodeId, hoveredIdea: idea, selectedNodeIds }: KeySituation): ExploreCommand | null {
  if (!idea) {
    const clusterId = NodeIdUtil.clusterIdIn(hoveredNodeId ?? '');

    return key === 'f' && clusterId !== null ? { kind: 'fold', clusterId, folded: false } : null;
  }

  if (key === 'd' && idea.proposedCutReason) return { kind: 'answerProposedCut', idea, accepts: true };

  if (key === 'v' && idea.proposedCutReason) return { kind: 'answerProposedCut', idea, accepts: false };

  if (key === 'x') return { kind: 'remove', idea };

  if (key === 'c') return { kind: 'togglePin', idea };

  if (key === 'e') return { kind: 'rename', idea };

  if (key === 'f' && idea.clusterId) return { kind: 'fold', clusterId: idea.clusterId, folded: true };

  if (key === 'g' && selectedNodeIds.length === 1 && !selectedNodeIds.includes(idea.id)) return { kind: 'merge', nodeIds: [...selectedNodeIds, idea.id] };
  const to = HOLDING_PLACE_OF_KEY.get(key);

  return to ? { kind: 'cut', idea, to } : null;
}

function mergeCommand(key: string, selectedNodeIds: string[]): ExploreCommand | null {
  return key === 'g' && selectedNodeIds.length === 2 ? { kind: 'merge', nodeIds: selectedNodeIds } : null;
}

/** Any other character, typed with no balloon under the pointer, starts finding one. */
function findCommand(pressedKey: string, { hoveredNodeId }: KeySituation): ExploreCommand | null {
  return !hoveredNodeId && pressedKey.length === 1 && /\S/.test(pressedKey) ? { kind: 'find', firstCharacter: pressedKey } : null;
}
