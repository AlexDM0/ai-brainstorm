# Brainstorm board reference

The commands, the HTTP API Claude uses, and the page's keys. The [README](../README.md) is the overview.

## Running the board

```bash
brainstorm serve sessions/my-topic.json --port 4400 --topic "Which statistics should the system collect?"
```

The board opens on <http://localhost:4400>. The state lives in one file, `board.json` in the current folder unless
another path is given. `--port` defaults to 4400. `--topic` is used only when the file does not exist yet.
`brainstorm help` lists the commands and names this folder.

A board from an earlier version opens as it is, and gets today's format with its next change. When the file cannot be used,
the server stops, names the file and the field, and leaves the file as it was.

## How the two sides meet

- The server owns `board.json`, the single source of truth. Every change, from the page or from Claude, goes through
  its API, is written to the file and pushed to every open page over server-sent events. No reload.
- Claude changes the board with plain `curl` requests.
- Claude is not told when the owner changes the board. The owner says so in the conversation, and Claude then asks
  what changed since the revision it last saw.

## API for Claude

Every change is a `POST /api/actions` with one action, a list, or `{ "actions": [...] }`. A list lands as a whole or
not at all. Ideas, and clusters, are named by id or by their exact label (case is ignored). Requests from `curl` count
as Claude's; the page sends `"actor": "owner"`. The answer carries the new `revision` and a one-line summary per action;
an error answers 400 with `{ "error": "..." }`, also when a field
holds a value of the wrong type (a number for a text, a text for a list).

```bash
curl -s localhost:4400/api/actions -H 'Content-Type: application/json' -d '[
  {"type": "addIdea", "label": "Run outcomes", "author": "owner"},
  {"type": "addIdea", "label": "Reuse rate", "buildsOn": ["Run outcomes"]},
  {"type": "addIdea", "label": "Baseline first", "pullsAgainst": ["Run outcomes"], "place": "arrived"}
]'
```

What changed since revision 12, with a sentence per change and the changed items:

```bash
curl -s 'localhost:4400/api/changes?since=12'
```

The whole board: `curl -s localhost:4400/api/board`.

| Action | Fields | Effect |
| --- | --- | --- |
| `addIdea` | `label`, `author` (`owner` or `claude`, default the caller), `place` (`board` or `arrived`), `buildsOn`, `pullsAgainst`, `cluster` | A new balloon. `arrived` puts it in the strip under the graph for the owner to pull in or dismiss |
| `link` | `from`, `to`, `kind` (`buildsOn` default, `pullsAgainst` or `alternativeTo`) | `from` builds on `to` (drawn with an arrow); a pull is a tension; alternatives are a choice |
| `rankPossibilities` | `ideas` | Orders the possibilities row, first on the left |
| `describeIdea` | `idea`, `source`, `reason` | The sentence an idea came from and Claude's reason, shown in its detail area |
| `unlink` | `from`, `to` | |
| `move` | `idea`, `to` (`board`, `arrived`, `outOfScope`, `parked`) | Out of the graph into a holding list, or back; links are kept |
| `pin` | `idea`, `pinned` | Marks an idea as central |
| `rename` | `idea`, `label` | Fixes a misheard label; the id stays |
| `merge` | `keep`, `absorb` | `absorb` disappears; its links move to `keep` |
| `proposeCut` | `idea`, `reason` | Claude proposes a cut; the owner accepts (X) or keeps (K) |
| `setCutObjection` | `idea`, `reason` (or `null`) | Shown if the owner cuts an idea others build on |
| `cluster` | `label`, `ideas` | Groups ideas under a subject |
| `foldCluster` | `cluster`, `folded` | |
| `removeCluster` | `cluster` | Ungroups |
| `removeIdea` | `idea` | Deletes an idea and its links outright; for mistakes only |
| `setTopic` | `topic` | |

### Modelling the data

An optional step between Explore and Decide; its tab shows once it has started. A brainstorm holds any number of
sketches, each with a name and a source of any number of models in TypeScript-flavoured pseudocode. Sketches are named
by id or exact name.

| Action | Fields | Effect |
| --- | --- | --- |
| `startModelling` | | Opens the step, with an empty "Sketch 1" when there is none. From the owner it is a request; not undoable |
| `addSketch` | `name`, `source` | Both optional |
| `renameSketch` | `sketch`, `name` | Rewrites the references to it in other sketches; a name whose code name is taken keeps the old code name |
| `duplicateSketch` | `sketch` | Copies the source, not the changes |
| `removeSketch` | `sketch` | |
| `editSketch` | `sketch`, `source`, `basedOn`, `editId` | Replaces the source; consecutive edits by one side in one sketch are one history entry and one undo step |
| `sayAboutSketch` | `sketch`, `said`, `about` (the selected model, or `null`) | The owner's words, as a waiting change `M1`, `M2`, … (a request) |
| `proposeSketchChange` | `sketch`, `source`, `basedOn`, `result`, `change` | Claude's whole new source and one line on what it did; `change` names the waiting change it answers |
| `keepSketchChange`, `undoSketchChange` | `change` | The owner's verdict on a proposed change; undoing takes out only its own lines |

`basedOn` is the sketch's `revision` when its source was read. Anything that touches the sketch raises that revision:
an edit, something said about it, a verdict, an undo, or the rename of a sketch it refers to. A `proposeSketchChange` on
an older source is merged with what changed since, and its references follow the sketches renamed since. When both sides
changed the same lines, when the proposal uses a code name that changed hands since it was read, and for an `editSketch`
with an older `basedOn`, the answer is 400 and nothing changes: read the sketch again, put the change on top of the new
source, and send it with the new revision. `GET /api/changes` and `GET /api/board` both carry the sketches with their
revision.

An `editSketch` may carry an `editId`, unique per edit. A sketch lists the last twenty it took in as `acceptedEditIds`,
also those that changed nothing. A request with an id that is listed already is answered as a success and nothing in it is
applied, the other actions included, so a sender that lost the answer can send the same request again.

In a source, `?` in place of a type marks an open point, and `LearningLoop.Lesson` refers to the model `Lesson` in the
sketch "Learning loop", whose code name is `LearningLoop`.

### Deciding and planning

Decisions are named `D1`, `D2`, … in the order raised and never reused, also not after a removal or an undo; the working
assumptions are one group, `A`. Comments on the plan are named `C1`, `C2`, … in the same way.

| Action | Fields | Effect |
| --- | --- | --- |
| `setPhase` | `phase` (`explore`, `model`, `decide`, `plan`) | Switches the page; the owner's tabs do the same. `model` only once the step has started |
| `proposeDecisions` | `decisions`: a list of decision contents | Claude's list; deciding starts at once with the first point in focus. A point without a `kind` is `contested`. The list goes on after the numbers of earlier points, so it starts at `D1` only when none was added before; a `dependsOn` that names no point of the list is refused, and the answer says which numbers it gets |
| `addDecision` | decision content | A new point, with the next number; without a `kind` it is `raised` |
| `updateDecision` | `decision`, any decision content, `state` | Fills in or changes a point |
| `dropDecision`, `parkDecision` | `decision` | |
| `removeDecision` | `decision` | Takes a point off the list entirely, for one that should never have been a decision |
| `requestDecisionList` | `openPoints` | The owner pressed "Draft the decisions"; the page waits until Claude sends `proposeDecisions`. Open points of the sketches come along as `Learning loop · Lesson.keepFor` |
| `startDeciding` | | The owner accepts the list; proposed points become open |
| `focusDecision` | `decision` | The point in focus on the page |
| `answerDecision` | `decision`, `option` and/or `text` | The owner's answer: an option key, or anything typed in Other |
| `decide` | `decision`, `outcome`, `option` | Claude records the point as settled; `outcome` is the one-line reason the plan cites |
| `reopenDecision` | `decision` | Opens it again; settled points that depend on it are marked to check |
| `confirmAssumptions` | `indices` | The owner confirms working assumptions by position |
| `pullOutAssumption` | `index` | The owner pulls one out to decide on its own |
| `commentOnPlan` | `blockIndex`, `excerpt`, `text` | The owner's comment on one part of the plan (a request: it wakes Claude) |
| `resolvePlanComment` | `comment` | Claude handled it, and it disappears |
| `setPlan` | `markdown`, `updatedNote` | The plan document; `#D3` cites a decision, `[Proposed]` and `[Open]` mark what is not settled. The first `setPlan` after `completeReview` keeps the review mark, since it takes in what the review found; the next one clears it. A review that is still running keeps running |
| `endSession` | `choice` | The owner's choice of where the result goes |

Decision content: `title`, `kind` (`redLine`, `contested`, `assumptions`, `raised`), `sources` (ideas), `whyItMatters`,
`buildsOn`, `dependsOn` (decision ids), `facts` (`text`, `source`, `verified`), `options` (`key`, `label`, `author`,
`caseFor`, `caseAgainst`, `leadsTo`), `position`, `positionOption`, `flip`, `waitingOn` (a fact being checked),
`claudeReply` (the answer to what the owner typed in Other), `illustration` (optional markup, usually an SVG mock-up), and for the group `A`, `assumptions` (`text`, `reason`).

### Research and reviews

| Action | Fields | Effect |
| --- | --- | --- |
| `requestResearch` | `question`, `idea` | The owner asks for research (a request: it wakes Claude through the watcher) |
| `addResearch` | `question`, `ideas`, `decisions` | Claude starts research `R1`, `R2`, …; it shows as running |
| `completeResearch` | `research`, `summary`, `body` (markdown), `sources` (`title`, `url`) | The findings; sending it again rewrites them in place |
| `attachResearch` | `research`, `ideas`, `decisions` | Links research to balloons or decisions |
| `startReview`, `completeReview` | `target` (`plan` or a research id), `verdict`, `notes` | A separate agent's check; the page shows only that it ran |

`POST /api/undo` undoes the owner's last change; the page uses it for `Z`. In a sketch it takes out only what that
change did: what came after it, such as a change Claude proposed, stays. `undone` in the answer is `false` when all of it
had changed since, so that nothing was taken back; `keptIn` names the sketches where part of it stayed. Undoing a rename restores only the references the rename changed.
Undoing a change to decisions, or the start of deciding, also puts back the phase, the point in focus and whether deciding
had started, each only where it still is as that change left it. The start of deciding is not undone once a point was
raised, answered or settled since: its decisions stay as they are.

## On the page

Every shortcut sits under the left hand, so the right hand can stay on the mouse. Keys act on the balloon under the
pointer; `` ` `` (or `?`) lists them. `D` out of scope, `A` park, `X` deletes it from the board altogether, `C` pin, `E` rename, `F` fold a cluster,
on a cut Claude proposes, `D` accepts it and `V` keeps it, `T` on an arrival pulls it in, `R` on a list row restores it, `Z`
undoes. Click selects, Shift-click selects a second, `G` merges the second into the first. Typing with no balloon under
the pointer finds one. Balloons can be dragged.

Drag the background to pan; scroll or pinch to zoom; `W` fits everything back in view. The holding lists sit folded in
the top-right corner; click them or press `Q` to open them. The legend opens from the button beside them. `1` `2` `3` switch to Explore, Decide and Plan, or
`1` `2` `3` `4` to Explore, Model, Decide and Plan once the Model step has started; in Decide, `Tab` types in Other.

## Watching for the owner's changes

The board's history marks each entry as a `change` (an edit) or a `request` (the owner pressing a button that asks
Claude to act: modelling the data, something said about a sketch, "Draft the decisions", an answer to a decision, Go to
Plan, a comment on the plan, or research). `brainstorm watch [port]` polls the board every two seconds
and prints one line per request, and nothing for edits. Run under Claude Code's `Monitor` tool, it wakes Claude only
when asked.

## Checks

```bash
bun run typecheck
bun run lint
bun test
```

## Not in this prototype

Drilling into a cluster, a page-drafted decision list (the list waits for Claude), and an MCP endpoint. The undo history is kept in the
server's memory and is lost on restart.
