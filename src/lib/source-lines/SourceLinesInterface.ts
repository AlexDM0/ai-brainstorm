export type { ChangedLine, LineChanges } from './@types/SourceLineTypes.ts';

export { changedLines } from './ChangedLines.ts';

export { commonLines } from './CommonLines.ts';

export { declaredName } from './DeclaredName.ts';

export { modelNamesIn } from './ModelBlocks.ts';

export { locateAddedLines, revertChange, revertLines } from './RevertLines.ts';

export { mergeSources } from './MergeSources.ts';

export { SourceLineUtil } from './utils/SourceLineUtil.ts';

export { withLineFeeds } from './WithLineFeeds.ts';
