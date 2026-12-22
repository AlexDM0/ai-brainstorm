import type { BeforeImages, EntityKind } from '../transaction/@types/EntityTypes.ts';
import type { BoardTransaction } from '../transaction/BoardTransaction.ts';
import { EntityUtil } from '../transaction/utils/EntityUtil.ts';

/** Puts back what the before images hold, except the kinds that are left as they are now. */
export function restoreEntities(transaction: BoardTransaction, beforeImages: BeforeImages, leftKinds: EntityKind[]): void {
  for (const [key, beforeImage] of beforeImages) {
    const [kind, id] = EntityUtil.kindAndIdOf(key);

    if (leftKinds.includes(kind)) continue;
    transaction.touch(kind, id);
    const list = EntityUtil.listOf(transaction.board, kind);
    const index = list.findIndex((entity) => entity.id === id);

    if (beforeImage === null) {
      if (index >= 0) list.splice(index, 1);
    } else if (index >= 0) {
      list[index] = structuredClone(beforeImage);
    } else {
      list.push(structuredClone(beforeImage));
    }
  }
}
