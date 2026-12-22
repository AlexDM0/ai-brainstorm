# Brainstorm board reference

The commands, the HTTP API Claude uses, and the page's keys. The [README](../README.md) is the overview.

## Running the board

```bash
brainstorm serve sessions/my-topic.json --port 4400 --topic "Which statistics should the system collect?"
```

The board opens on <http://localhost:4400>. The state lives in one file, `board.json` in the current folder unless
another path is given; a missing folder is created. `--port` defaults to 4400. `--topic` is used only when the file does
not exist yet. An option also takes its value after an equals sign: `--port=4500`. `brainstorm help` lists the commands
and names this folder.

One server at a time serves a board file. A second one on the same file refuses to start and names the process that has it.
The running server keeps `board.json.lock` beside the file and removes it when it stops; one that a killed server left
behind blocks nothing. A server that cannot start, for this reason or because the port is in use or the file cannot be
written, says why and ends with exit code 1.

A board from an earlier version opens as it is, and gets today's format with its next change. When the file cannot be used,
the server stops, names the file and the field, and leaves the file as it was.

## How the two sides meet

- The server owns `board.json`, the single source of truth. Every change, from the page or from Claude, goes through
  its API, is written to the file and pushed to every open page over server-sent events. No reload.
- Claude changes the board with plain `curl` requests.
- The watcher tells Claude when the owner asks for something on the page. Claude is not told of other changes: the owner
  says so in the conversation, and Claude then asks what changed since the revision it last saw.

## API for Claude

Every change is a `POST /api/actions` with one action, a list, or `{ "actions": [...] }`. A list lands as a whole or
not at all. Ideas, and clusters, are named by id or by their exact label (case is ignored). Requests from `curl` count
as Claude's; the page sends `"actor": "owner"`. The answer carries the new `revision` and a one-line summary per action;
an error answers 400 with `{ "error": "..." }`, also when a field holds a value of the wrong type (a number for a text, a
text for a list). When the board file cannot be written the answer is 500 with the reason, and the change is not on the board.

The server listens on this machine only. Every API route answers 403 to a request for another host name than `localhost`,
`127.0.0.1` or `[::1]` with the board's port, and to one from a page of another origin. A `POST` without
`Content-Type: application/json` answers 415. A refused request changes nothing.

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

`since` must be a whole number; anything else answers 400. `opened` in the answer names the board file, when the server
opened it (`at`, in milliseconds since 1970) and the revision it had then.

The whole board: `curl -s localhost:4400/api/board`.

| Action | Fields | Effect |
| --- | --- | --- |
| `addIdea` | `label`, `author` (`owner` or `claude`, default the caller), `place` (`board` or `possible`), `buildsOn`, `pullsAgainst`, `cluster`, `source`, `reason` | A new balloon. `possible` puts it in the possibilities row under the graph, which holds ten, for the owner to pull in or dismiss; `arrived` means the same |
| `link` | `from`, `to`, `kind` (`buildsOn` default, `pullsAgainst` or `alternativeTo`) | `from` builds on `to` (drawn with an arrow); a pull is a tension; alternatives are a choice |
| `rankPossibilities` | `ideas` | Puts these first in the possibilities row, from the left; the others follow in the order they had. Refused for an idea outside the row |
| `describeIdea` | `idea`, `source`, `reason` | The sentence an idea came from and Claude's reason, shown in its detail area |
| `unlink` | `from`, `to` | |
| `move` | `idea`, `to` (`board`, `arrived`, `outOfScope`, `parked`) | Out of the graph into a holding list, or back; links are kept |
| `pin` | `idea`, `pinned` | Marks an idea as central |
| `rename` | `idea`, `label` | Fixes a misheard label; the id stays |
| `merge` | `keep`, `absorb` | `absorb` disappears; its links move to `keep`, and research and decisions that named it name `keep` |
| `proposeCut` | `idea`, `reason` | Claude proposes a cut; the owner accepts it (`D`) or keeps the idea (`V`) |
| `answerProposedCut` | `idea`, `accept` | The owner's answer to it |
| `setCutObjection` | `idea`, `reason` (or `null`) | Shown if the owner cuts an idea others build on |
| `cluster` | `label`, `ideas` | Groups ideas under a subject; `label` can also be the id of a cluster |
| `foldCluster` | `cluster`, `folded` | |
| `removeCluster` | `cluster` | Ungroups |
| `removeIdea` | `idea` | Deletes an idea and its links outright; for mistakes only. The id of an idea or cluster that is gone is never given to a new one |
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
| `editSketch` | `sketch`, `source`, `basedOn`, `editId`, `follows`, `replaces` | Replaces the source; consecutive edits by one side in one sketch are one history entry and one undo step |
| `sayAboutSketch` | `sketch`, `said`, `about` (the selected model, or `null`) | The owner's words, as a waiting change `M1`, `M2`, … (a request) |
| `proposeSketchChange` | `sketch`, `source`, `basedOn`, `result`, `change` | Claude's whole new source and one line on what it did; `change` names the waiting change it answers |
| `keepSketchChange`, `undoSketchChange` | `change` | The owner's verdict on a proposed change; undoing takes out only its own lines. A model that the change added and that was edited since stays whole, and the answer names it; a removed field whose model is gone stays out |

`basedOn` is the sketch's `revision` when its source was read. Anything that touches the sketch raises that revision:
an edit, something said about it, a verdict, an undo, or the rename of a sketch it refers to. A `proposeSketchChange` on
an older source is merged with what changed since, model by model, and its references follow the sketches renamed since.
A model is known by its name; one with a new name is the old one only when it kept most of its fields, two at least,
or when nothing but its name changed. A model that one side deleted and the other side changed stays whole, with the change
in it; one that the other side left as it was is deleted. A field that one side only moved is there once; where the other side changed the
same lines, it stays where that side has it. Two models that the merge puts side by side get one blank line between them, unless both are one-line types typed without one; blank lines that
a side typed between two other models stay. When both sides changed the same lines (blank lines do not count), when the proposal uses a code name that
changed hands since it was read, and for an `editSketch` with an older `basedOn` and no `follows`, the answer is 400 and nothing changes: read the sketch again, put the change on top of the new
source, and send it with the new revision. `GET /api/changes` and `GET /api/board` both carry the sketches with their
revision.

An `editSketch` may carry an `editId`, unique per edit. A sketch lists the last twenty it took in as `acceptedEditIds`,
also those that changed nothing. A request with an id that is listed already is answered as a success and nothing in it is
applied, the other actions included, so a sender that lost the answer can send the same request again.

`follows` is for a sender that cannot wait for an answer, such as the page while it closes. It lists the `editId`s of the
edits sent before this one whose outcome is unknown: those on the same `basedOn`, and those with a `follows` of their own
that the sketch did not list yet at that revision. The list may be empty. An older `basedOn` is
then no reason to refuse: the edit is merged with what changed since the listed edit that landed, or since `basedOn` when
none did, and its references follow the sketches renamed since. It is refused, as a proposal is, when both sides changed the same lines, and when the server restarted since.
Lines that were only added between lines that this edit deletes are no reason to refuse it: they stay, and
so does the whole model when they were added to one that it deletes.

`replaces` lists the same `editId`s for an edit that waits for its answer. It gives no merge: an older `basedOn` is still
refused. Once an edit landed, each edit that its `follows` or `replaces` names is refused when it arrives later, because
the one that landed holds what those changed. Both fields are optional.

A `source` with Windows line ends (CRLF) is kept with line feeds, also one in a board file from an earlier version.

In a source, `?` in place of a type marks an open point, and `LearningLoop.Lesson` refers to the model `Lesson` in the
sketch "Learning loop", whose code name is `LearningLoop`.

### Deciding and planning

Decisions are named `D1`, `D2`, … in the order raised and never reused, also not after a removal or an undo; the working
assumptions are one group, `A`. Comments on the plan are named `C1`, `C2`, … in the same way.

| Action | Fields | Effect |
| --- | --- | --- |
| `setPhase` | `phase` (`explore`, `model`, `decide`, `plan`) | Switches the page; the owner's tabs do the same. `model` only once the step has started |
| `proposeDecisions` | `decisions`: a list of decision contents | Claude's list; deciding starts at once with the first point in focus. A point without a `kind` is `contested`. The list goes on after the numbers of earlier points, so it starts at `D1` only when none was added before; a `dependsOn` that names no point of the list is refused, and the answer says which numbers it gets. Refused with a second group of assumptions, and once deciding has started, unless every point was removed |
| `addDecision` | decision content | A new point, with the next number; without a `kind` it is `raised` |
| `updateDecision` | `decision`, any decision content, `state` | Fills in or changes a point. A point that it opens again, or that has to wait for a fact, loses its outcome |
| `dropDecision`, `parkDecision` | `decision` | The point waits for no check any more, and a later answer does not mark it for one |
| `removeDecision` | `decision` | Takes a point off the list entirely, for one that should never have been a decision |
| `requestDecisionList` | `openPoints` | The owner pressed "Draft the decisions"; the page waits until Claude sends `proposeDecisions`. Open points of the sketches come along as `Learning loop · Lesson.keepFor` |
| `startDeciding` | | The owner accepts the list; proposed points become open |
| `focusDecision` | `decision` | The point in focus on the page |
| `answerDecision` | `decision`, `option` and/or `text` | The owner's answer: an option key, or anything typed in Other |
| `decide` | `decision`, `outcome`, `option` | Claude records the point as settled; `outcome` is the one-line reason the plan cites |
| `confirmCurrent` | `decisions` | Claude checked these after an answer upstream, and they still hold |
| `reopenDecision` | `decision` | Opens it again, without its answer, its outcome and the fact it waited for; settled points that depend on it are marked to check. The assumptions of `A` are all open to confirm again |
| `confirmAssumptions` | `assumptions`: a list of `index` (counted from 0) with `text` | The owner confirms working assumptions; one that was pulled out is refused. Refused as a whole when a text is not at its position any more, because the assumptions changed |
| `pullOutAssumption` | `index`, `text` | The owner pulls one out to decide on its own; it is then not confirmed any more. Refused in the same way when the assumptions changed |
| `requestPlan` | | The owner pressed Go to Plan (a request: it wakes Claude) |
| `setPlanProgress` | `step` (or `null`) | What Claude is doing on the plan, shown with a spinner; `null` when it is done |
| `commentOnPlan` | `blockIndex`, `excerpt`, `text` | The owner's comment on one part of the plan, counted from 0 (a request: it wakes Claude) |
| `resolvePlanComment` | `comment` | Claude handled it, and it disappears |
| `setPlan` | `markdown`, `updatedNote` | The plan document; `#D3` cites a decision, `[Proposed]` and `[Open]` mark what is not settled. The first `setPlan` after `completeReview` keeps the review mark, since it takes in what the review found; the next one clears it. A review that is still running keeps running |
| `endSession` | `choice` | The owner's choice of where the result goes |

Decision content: `title`, `kind` (`redLine`, `contested`, `assumptions`, `raised`), `sources` (ideas), `whyItMatters`,
`buildsOn`, `dependsOn` (decision ids), `facts` (`text`, `source`, `verified`), `options` (`key`, `label`, `author`,
`caseFor`, `caseAgainst`, `leadsTo`), `position`, `positionOption`, `flip`, `waitingOn` (a fact being checked),
`claudeReply` (the answer to what the owner typed in Other), `illustration` (optional markup, usually an SVG mock-up), and
for the group `A`, `assumptions` (`text`, `reason`).

- `kind`: `assumptions` is for the group `A` alone, and `A` has no other. Without a `title` the group is called "Working
  assumptions".
- `dependsOn`: ids in any case, of points that are on the board; the point itself is refused.
- `options`: a new list replaces the old one. Two options with the same key are refused; an option without a key gets the
  letter of its place. A position or an answer that names an option that is gone is cleared, and an answered point is then
  open again.
- `assumptions`: a new list replaces the old one, and opens the group again when it was settled.

What the page shows of outside text: raw HTML in markdown (`setPlan`, `completeResearch`) shows as text, `#D3` and `#R1`
cite in running text but not in code or links, and a link or source opens only for `http`, `https`, `mailto` or a relative
address. An `illustration` keeps shapes, text, gradients, filters, classes, inline styles, a `<style>` with ordinary and
`@media` rules (it applies to the illustration only) and simple HTML. Everything else is left out, such as scripts, event
attributes, `data-` attributes, frames, `<img>` and animation.

### Research and reviews

| Action | Fields | Effect |
| --- | --- | --- |
| `requestResearch` | `question`, `idea` | The owner asks for research (a request: it wakes Claude through the watcher) |
| `addResearch` | `question`, `title`, `ideas`, `decisions` | Claude starts research `R1`, `R2`, …; it shows as running |
| `completeResearch` | `research`, `summary`, `body` (markdown), `sources` (`title`, `url`) | The findings; sending it again rewrites them in place |
| `attachResearch` | `research`, `ideas`, `decisions` | Links research to balloons or decisions |
| `startReview`, `completeReview` | `target` (`plan` or a research id), `verdict`, `notes` | A separate agent's check; the page shows only that it ran |

`POST /api/undo` undoes the owner's last change; the page uses it for `Z`. With a `revision` (the one that
`POST /api/actions` answered with) it is refused, and nothing changes, unless the last change that can be undone made that
revision; the Undo button of a message sends it. An action that only opens a tab or puts a point in focus cannot be undone.

An undo takes back only what that change did and what still is as it left it: what came after it, such as a text or a
change from Claude, stays. The state of a point goes back only when its answer, its outcome, what it waits on, its
assumptions and its mark for a check are all as the change left them; that Claude only cleared the mark holds nothing
back. A mark comes back only on a point whose state did not change since. The board stays
consistent, so a link does not come back without both its ideas or beside a newer one, nor an idea whose name is taken,
that Claude merged or removed since, or that finds the possibilities row full. An idea that Claude linked, a cluster that
Claude used, and an idea or a point that a later point or research names, are not taken off. An order of the possibilities
goes back whole or not at all. `undone` in the answer is `false` when nothing was taken back because of this; `keptIn`
names where part of the change stayed, and `summaries` says why. Undoing the rename of a sketch restores only the
references the rename changed. A model that the change added stays whole when Claude changed it since, and a model that Claude
deleted since does not come back.

Undoing a change to decisions, or the start of deciding, also puts back the phase, the point in focus and whether deciding
had started, each only where it still is as that change left it. The start of deciding is not undone once a point was
raised or got another state since: its decisions stay as they are.

## On the page

Every shortcut sits under the left hand, so the right hand can stay on the mouse. Keys act on the balloon under the
pointer; `` ` `` (or `?`) lists them. `D` out of scope, `A` park, `X` deletes it from the board altogether, `C` pin, `E`
rename, `F` fold a cluster, on a cut Claude proposes, `D` accepts it and `V` keeps it, `T` on a possibility pulls it in, `R`
on a list row restores it, `Z` undoes. Click selects and shows the idea's details, Shift-click selects a second, `G` merges
the second into the first. Typing with no balloon under the pointer finds one. Balloons can be dragged.

Drag the background to pan; scroll or pinch to zoom; `W` fits everything back in view. Zooming far out shows every cluster
as one balloon, only on the page and not on the board; a click on one zooms in to its ideas. A possibility dragged onto
another in the row takes its place. The holding lists sit folded in
the top-right corner; click them or press `Q` to open them. The legend opens from the button beside them. `1` `2` `3`
switch to Explore, Decide and Plan, or `1` `2` `3` `4` to Explore, Model, Decide and Plan once the Model step has started;
the number of the page in view does nothing. In Decide, `Tab` types in Other when nothing on the page has the focus; from an
option, a button or a field it moves on as in any page, and these keep the focus when the board changes. So do the buttons and links of Plan, of a research card and of the popover below a tab, and a decision that is open on a citation in Plan stays open. `Z` undoes in Model, Decide and Plan too, outside a text field.

`Enter` presses the button that has the focus. When the page asks about a cut and no button has it, `Enter` confirms the cut.

An answer or a comment on the plan stays on the page, with its text and choice, until the server took it: a change of the
board or a failed request does not remove it. An answer that is not sent yet stays below the outcome when Claude settles its
decision. A comment stays with its block when the plan moves around it; a sent comment whose text a rewrite took out shows
above the plan, with that text. An unticked assumption stays unticked; when Claude replaces its text, each new assumption in
the list starts unticked. "Full research" stays open or closed as it was left. A theme that cannot be saved holds until the
page is closed, and a message says so.

Decisions that Claude adds before deciding starts are listed in Decide, with a button Start deciding (`startDeciding`). While
Claude drafts the list the button is away. Once every point was removed, Decide shows that there are no decisions yet, or that
Claude drafts them. Go to Plan asks for a plan once: while Claude writes it, the button only shows the
Plan page.

### The Model step

The step starts when the owner asks Claude for it, or presses Decide while there are no decisions yet and chooses "Model the
data first". Its tab stays from then on.

- **Sketches**, on the left: every sketch with its models, New sketch, and Compare, which shows them all side by side. The
  name above a sketch can be changed in place; Duplicate copies it. A sketch can be removed only through the API.
- **Code**: the source, coloured and checked while typing. Notes beside a line say what is wrong, with a button that fixes
  it where there is an obvious fix; a type that is not modelled yet is a hint, with a button that adds it, and one that
  looks like a known type gets a button for each: use that type, or add this one. A plain sentence typed between the code is
  no error: "Model this" sends it to Claude and takes the line out. In an `enum`, names with commas between them
  (`Red, Green, Blue`) are its entries, not a sentence.
- **Map**: the same sketch as cards with lines for the references. Models of other sketches show as dashed cards. A click on
  a card selects it, so that what is said next is about that model.
- **Changes**: "Say or write a change" takes typed or dictated words, for which any dictation tool will do. Claude's
  answer is marked in the code and on the map until the owner presses Keep or Undo. Until then it also lists each field that
  came or went, `Run.source.kind: string` for one in a nested object, and a whole model as its name and number of fields. A
  field that only moved up or down is not listed; one that moved into or out of a nested object is, on both sides.
- **References**: a model in another sketch is always written with the name of that sketch, `LearningLoop.Lesson`. A bare name
  that exists only elsewhere gets a button that completes it, one for each sketch that has it.
- **On to Decide**: Draft the decisions lists every open point (`?`) first; the ones left checked go along.

`Tab` indents and `Shift` `Tab` takes the indent off, `Cmd` or `Ctrl` with `Enter` sends what is said, `Esc` leaves a field,
and `Z` undoes outside one. The check reads `interface`, `type` and `enum`, primitives, literals, unions, arrays, optional
fields, nested objects and line comments; type parameters on a declaration, function types and block comments it does not
read.

## Watching for the owner's changes

The board's history marks each entry as a `change` (an edit) or a `request` (the owner pressing a button that asks
Claude to act: modelling the data, something said about a sketch, "Draft the decisions", an answer to a decision, Go to
Plan, a comment on the plan, or research). `brainstorm watch [port]` polls the board every two seconds
and prints one line per request, and nothing for edits or for requests from before it started. It may start before the
server, and goes on after the server restarts. Run under Claude Code's `Monitor` tool, it wakes Claude only
when asked.

## Checks

```bash
bun run typecheck
bun run lint
bun test
```

## Not in this prototype

Drilling into a cluster, a page-drafted decision list (the list waits for Claude), removing a sketch from the page, and an
MCP endpoint. The undo history is kept in the server's memory and is lost on restart.
