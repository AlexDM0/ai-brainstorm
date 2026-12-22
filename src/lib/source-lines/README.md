# source-lines

Line-based changes to a text that several people edit: what changed between two versions, where those lines are now,
how to take the change back after later edits, and a three-way merge. It knows brackets and the first line of a model
(`interface`, `type`, `enum`), to tell look-alike lines apart. Import from `SourceLinesInterface.ts` only.
