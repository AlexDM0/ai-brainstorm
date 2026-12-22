/** How the brackets on some lines add up: `net` below them, `lowest` how far they step out of the block they start in. */
export interface Nesting {
  net:    number;
  lowest: number;
}

const FLAT: Nesting = { net: 0, lowest: 0 };

function nestingOf(text: string): Nesting {
  const brackets = text.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\/\/.*/g, '').match(/[{}()[\]]/g) ?? [];
  let net = 0;
  let lowest = 0;

  for (const bracket of brackets) {
    net += '{(['.includes(bracket) ? 1 : -1;
    lowest = Math.min(lowest, net);
  }

  return { net, lowest };
}

function stack(above: Nesting, below: Nesting): Nesting {
  return { net: above.net + below.net, lowest: Math.min(above.lowest, above.net + below.lowest) };
}

export const NestingUtil = { FLAT, nestingOf, stack } as const;
