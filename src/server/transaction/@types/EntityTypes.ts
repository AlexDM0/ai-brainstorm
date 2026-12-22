import type { Cluster, Decision, Idea, Link, Sketch } from '../../../shared/board.ts';

/** The parts of the board that carry a revision, are listed when removed, and can be undone. */
export type EntityKind = 'idea' | 'link' | 'cluster' | 'decision' | 'sketch';

export type Entity = Idea | Link | Cluster | Decision | Sketch;

export type EntityKey = `${EntityKind}:${string}`;

/** What each touched entity was before a transaction; null where it did not exist. */
export type BeforeImages = ReadonlyMap<EntityKey, Entity | null>;
