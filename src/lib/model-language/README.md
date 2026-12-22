# model-language

Reads TypeScript-flavoured pseudocode for data models: tokens to colour, the models, open points (`?`), references to
other sketches, and what does not read well, with ways to fix it. It never throws and never words an issue: each has a
typed reason. Import from `ModelLanguageInterface.ts` only.

Not read: type parameters on a declaration, function types and block comments.
