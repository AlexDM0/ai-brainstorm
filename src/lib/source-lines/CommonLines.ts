/**
 * The longest common subsequence, as pairs of indexes. A line that is only in `before` never has its own text as the next
 * common line: revertLines counts on that to see that a line is back already.
 */
export function commonLines<Line>(before: readonly Line[], after: readonly Line[]): [beforeIndex: number, afterIndex: number][] {
  const width = after.length + 1;
  const lengths = new Uint32Array((before.length + 1) * width);
  const lengthFrom = (beforeIndex: number, afterIndex: number) => lengths[beforeIndex * width + afterIndex] ?? 0;

  for (let i = before.length - 1; i >= 0; i--) {
    for (let j = after.length - 1; j >= 0; j--) {
      lengths[i * width + j] = before[i] === after[j] ? lengthFrom(i + 1, j + 1) + 1 : Math.max(lengthFrom(i + 1, j), lengthFrom(i, j + 1));
    }
  }

  const pairs: [number, number][] = [];
  let beforeIndex = 0;
  let afterIndex = 0;

  while (beforeIndex < before.length && afterIndex < after.length) {
    if (before[beforeIndex] === after[afterIndex]) pairs.push([beforeIndex++, afterIndex++]);
    else if (lengthFrom(beforeIndex, afterIndex + 1) >= lengthFrom(beforeIndex + 1, afterIndex)) afterIndex++;
    else beforeIndex++;
  }

  return pairs;
}
