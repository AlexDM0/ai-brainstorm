import type {
  Assumption, Board, CheckedFact, Cluster, Decision, DecisionOption, HistoryEntry, Idea, IdeaPlace, Link, Plan, PlanComment, Removal, Research, Review, Sketch, SketchChange,
} from '../../../../shared/board.ts';
import type { FieldProblem, JsonValue } from '../../@types/FieldCheckTypes.ts';

/** Why a board file is refused. */
export type BoardFileRefusal =
  | { reason: 'unreadable'; detail: string }
  | { reason: 'notJson'; detail: string }
  | { reason: 'notABoard' }
  | { reason: 'unwritable'; detail: string }
  | { reason: 'inUse'; processId: number | null }
  | ({ reason: 'fieldUnusable' } & FieldProblem);

/** A record of which only some fields are sure to be there: an older version did not know the others yet. */
type Older<Item, Required extends keyof Item> = Partial<Item> & Pick<Item, Required>;

export type StoredIdea = Omit<Older<Idea, 'id' | 'label'>, 'place'> & { place?: IdeaPlace | 'settled' };

export type StoredLink = Older<Link, 'id' | 'kind' | 'from' | 'to'>;

export type StoredCluster = Older<Cluster, 'id' | 'label'>;

export type StoredReview = Older<Review, 'state'>;

export type StoredDecision = Omit<Older<Decision, 'id' | 'title'>, 'dependsOn' | 'facts' | 'options' | 'assumptions'> & {
  dependsOn?:   JsonValue;
  facts?:       Older<CheckedFact, 'text'>[];
  options?:     Older<DecisionOption, 'key' | 'label'>[];
  assumptions?: Older<Assumption, 'text'>[];
};

export type StoredSketchChange = Older<SketchChange, 'id' | 'state'>;

export type StoredSketch = Omit<Older<Sketch, 'id' | 'name' | 'codeName' | 'source'>, 'changes'> & { changes?: StoredSketchChange[] };

export type StoredResearch = Omit<Older<Research, 'id' | 'question'>, 'review'> & { review?: StoredReview | null };

export type StoredPlan = Omit<Older<Plan, 'markdown'>, 'comments' | 'review'> & { comments?: Older<PlanComment, 'id' | 'text'>[]; review?: StoredReview | null };

/** The board file as any version may have written it. */
export type StoredBoard = Omit<Older<Board, 'revision' | 'topic'>, 'ideas' | 'links' | 'clusters' | 'decisions' | 'sketches' | 'plan' | 'research' | 'history' | 'removals'> & {
  ideas?:     StoredIdea[];
  links?:     StoredLink[];
  clusters?:  StoredCluster[];
  decisions?: StoredDecision[];
  sketches?:  StoredSketch[];
  plan?:      StoredPlan | null;
  research?:  StoredResearch[];
  history?:   Older<HistoryEntry, 'summary'>[];
  removals?:  Older<Removal, 'kind' | 'id'>[];
};
