import type { Entity, EntityKey, EntityKind } from '../../transaction/@types/EntityTypes.ts';

/** What an action made of an entity; null where it did not exist. */
export interface EntityImages {
  before: Entity | null;
  after:  Entity | null;
}

export type ImagesByEntity = ReadonlyMap<EntityKey, EntityImages>;

/** The smallest thing an undo does or leaves: bring an entity back, take it off, or restore fields that belong together. */
export interface UndoPart extends EntityImages {
  kind:   EntityKind;
  id:     string;
  change: 'putBack' | 'takeOff' | 'restoreFields';
  /** Only for `restoreFields`. */
  fields: string[];
}

export type StayReason = 'changedSince' | 'nameIsTaken' | 'rowIsFull';

/** `reason` is null for a part that only follows another one that stays, which tells enough. */
export interface StayingPart {
  part:   UndoPart;
  reason: StayReason | null;
}

/** Something of the action that an undo left on the board, by the name User knows it by. */
export interface Stay {
  kind:   EntityKind;
  name:   string;
  reason: StayReason;
}
