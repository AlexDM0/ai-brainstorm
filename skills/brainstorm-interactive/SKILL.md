---
name: brainstorm-interactive
description: The brainstorm with the brainstorm board beside it, a prototype. Claude runs the brainstorm session and keeps a live board (a local page of floating idea balloons, with holding lists) in step with it through the board's HTTP API, and reads User's changes to the board back. Use only when User types /brainstorm-interactive or explicitly asks for the interactive brainstorm or a brainstorm with the board; never start it on your own.
---

# Brainstorm interactive: the brainstorm with the board

First read `~/.claude/skills/brainstorm/SKILL.md` in full and follow it: it is the session. This skill adds the
board, a page beside the conversation that shows the exploring as it happens. Where the two differ, this skill wins:
User asked for the board by starting this skill, so brainstorm's "no diagrams or artifacts" does not cover it, and
the board's server writing `board.json` is not Claude writing files.

The board is a prototype served by the `brainstorm` command (`brainstorm help` names its folder; `docs/reference.md`
there has the full API). It has three phases, matching brainstorm's: Explore (the graph), Decide (the drill-down) and Plan
(the plan document). Between Explore and Decide sits an optional step, Model (sketches of the data), which exists only
once User asks for it.

## Starting the board

Before the first reply of the session:

1. Pick the brainstorm's folder as brainstorm does for `plan.md` (inside a repository
   `.claude/.evidence/brainstorms/<YYYY-MM-DD>-<topic>/`, after checking `.claude/.evidence/` is gitignored; outside a
   repository ask User). The board's state lives there as `board.json`, beside the plan to come.
2. See whether a board already answers: `curl -s localhost:4400/api/board`. If it answers with this session's topic,
   use it. If it answers with another topic, or nothing answers, start one on the first free port from 4400 up, in the
   background (`run_in_background`), and keep its task id so you can stop it at the end:

   ```bash
   brainstorm serve "<absolute path to the folder>/board.json" --port 4400 --topic "<the topic as a question>"
   ```

   The topic is the question the session is about, in User's words, sentence case, as one line.
3. Start the change watcher with the `Monitor` tool: `brainstorm watch <port>`,
   with the longest timeout, and start it again each time it expires. It polls the board without costing tokens and
   prints a line only when User asks Claude for something on the page: to model the data, something said about a
   sketch, "Draft the decisions", Next on a decision (User's answer), Go to Plan, or a comment on the plan. Ordinary
   edits, typing in a sketch included, never wake Claude. It does not print requests from before it started: after each
   new start, read `/api/changes` since the last revision seen.
4. Tell User in one line where the board is (`http://localhost:<port>`), and that changes they make there reach you
   when they say so. Nothing else about the board in that turn.

A session resumed on an existing `board.json` starts the server on that file; the topic is already in it. When
the server answers that a process already serves that file, the board is running on another port: find that port and use it.

## The API in one paragraph

Every change is one `POST /api/actions` with a JSON list of actions, applied all or nothing. Ideas are named by id or
by exact label. Send the body through a quoted heredoc, so apostrophes in labels cannot break the shell:

```bash
curl -s localhost:4400/api/actions -H 'Content-Type: application/json' --data-binary @- <<'JSON'
[
  {"type": "addIdea", "label": "Run outcomes", "author": "owner"},
  {"type": "addIdea", "label": "Reuse rate", "author": "claude", "place": "arrived", "buildsOn": ["Run outcomes"]},
  {"type": "link", "from": "Baseline first", "to": "Run outcomes", "kind": "pullsAgainst"}
]
JSON
```

The answer carries `revision`; remember the latest one you saw. The actions: `addIdea` (`label`, `author`, `place`
`board`/`arrived`, `buildsOn`, `pullsAgainst`, `cluster`), `link` (`from` builds on `to`, or `kind: "pullsAgainst"`),
`unlink`, `move` (`to`: `board`, `arrived`, `outOfScope`, `parked`), `pin`, `rename`, `merge` (`keep`,
`absorb`), `proposeCut` (`idea`, `reason`), `setCutObjection` (`idea`, `reason` or `null`), `cluster` (`label`,
`ideas`), `foldCluster`, `removeCluster`, `removeIdea` (mistakes only), `setTopic`. An error answers 400 with the
reason. A `POST` without the header `Content-Type: application/json` answers 415 and changes nothing.
`GET /api/changes?since=<revision>` returns one sentence per change since then, and who made it.

## Keeping the board in step while exploring

Write the reply first, as brainstorm says. Then, in the same turn, bring the board up to date with one request:

- **User's ideas** go on the board as `author: "owner"`, `place: "board"`. Each idea in a dump that is an idea of its
  own gets a balloon; two phrasings of one idea get one balloon.
- **Claude's own ideas** become balloons only once the conversation takes them in: User builds on one, agrees with it,
  or both carry it forward (decided in the board's own brainstorm, D1 and D2). Several can go on together; an idea
  nobody picked up stays off the board.
- **Possibilities.** An idea said but not taken in goes to the possibilities row instead (`place: "possible"`): at
  most ten, ranked from the left. Keep the ranking current with `rankPossibilities` (most worth taking in first; ideas
  left out keep their order after the named ones, and an idea outside the row is refused); User
  may reorder by dragging, and that order holds until the talk moves on. When the row is full, pull one in or drop one
  before adding another.
- **Detail.** Give every balloon its `source` (the sentence it came from, in the speaker's words) and, for Claude's
  own ideas, a one-line `reason`; both show in the balloon's detail area. `describeIdea` fills them in later.
- **Labels** are one to four words, a noun phrase, in User's words where User said it; never a sentence. Fix a misheard
  dictated word with `rename` once User confirms it.
- **Links** carry the reading: `buildsOn` from the idea to what it rests on (drawn with an arrow), `pullsAgainst` for
  every tension Claude names, and `alternativeTo` for two ideas of which only one can win, so Decide can tell a choice
  from a tension. A tension left open in the chat is a red line on the board; that is what the drill-down later turns into
  questions.
- **Clusters** group balloons once a subject has three or more ideas; name the cluster by its subject.
- **What Claude would cut** (brainstorm's "also name what in the pile Claude would cut") becomes `proposeCut`
  with the reason in one line. User accepts or refuses it on the board.
- **An idea Claude thinks the rest depends on** gets a `setCutObjection` with the reason, so a cut on the board shows
  Claude's objection before it lands.
- Only what was said in this turn's exchange changes. Never add an idea to the board that is not in the conversation,
  and never move or pin something User did not say: the holding lists and pins are User's.
- Say nothing about the update in the reply. Mention the board only when a request failed and the board is behind;
  then say so in one line and fix it.

## User's changes on the board

A watcher line is a request from User: act on it now, as the list below says. Before acting, read `/api/changes`
since the last revision seen, so the edits User made meanwhile are taken in too. Otherwise Claude learns of edits only
when User says they made them. When User says they did ("I moved some things", "look at the board"),
or a request fails because an idea is not found, read `GET /api/changes?since=<the last revision you saw>` before
answering, then answer as brainstorm says for the same thing said in words:

- **Out of scope** and **Parked** are User putting an idea out of scope or parking it: they go in the tally. When it
  is something other ideas build on, say what goes with it; ask the reason only when the cut is surprising.
- **Asked for the decision list** (`asked Claude to draft the decision list`): User pressed "Draft the decisions" on
  the page, which shows a spinner until the list arrives. That is User starting the drill-down: draft the list now, as
  "Drilling down on the board" says.
- **Asked to model the data** (`asked Claude to model the data`) or **said something about a sketch** (`said M3 about
  the sketch …`): act as "Modelling the data on the board" says.
- **Deleted** ideas are gone on purpose: User did not want them on the board at all. Do not add one back unless
  User brings it up again.
- **Pinned** is User naming the idea as central: take it as the centre of the reading from now on.
- **Accepted or refused cuts, renames, merges, pulled-in arrivals** are User's answers; carry on from them without
  asking again.
- **Restored** ideas are back in play, with their old links.

Answer from the board's state, not from memory: the board is the tally while exploring.

## Research on the board

User asks for research in the chat. The board shows it; it has no button to ask.

1. Send `addResearch` with the question, a short `title` (a few words, like a balloon label) and the balloons or
   decisions it concerns. It shows as running, `R1`, `R2`, …, in the lists bar.
2. Start a background research subagent (model `opus`, medium effort) with the question and a word cap, and carry on
   with the conversation, as brainstorm's research rule says.
3. When it returns, send `completeResearch` with a one-line `summary`, the full findings as markdown `body`, and the
   `sources`. It then joins the graph as a research node, tied by a dotted line to the balloons it concerns. Findings
   that the discussion takes in become balloons of their own, linked with `attachResearch`.
4. Then start a second, separate subagent to check the research for accuracy against its sources: `startReview` with
   the research id, and when it returns, correct the research in place with `completeResearch` and send
   `completeReview` (`holds`, `corrected` or `disputed`). Research is a final document like the plan: it carries no
   trace of what the check changed, and the page shows only that it was checked.
5. Report in the chat what it found and what it changes, in a few lines.

A decision's card shows the research on its point; the plan cites research as `#R1` next to the sentence it supports.
Once the plan is written, have a separate subagent review it the same way (`startReview` / `completeReview` with
target `plan`), and then rewrite the plan in place with what it finds, in one `setPlan` after `completeReview`: that
rewrite keeps the review mark, a later one clears it.

Write the plan and the research body in plain markdown: the page shows raw HTML as text, `<br>` and comments included.

## Modelling the data on the board

Optional, and only when User asks for it, on the page or in the chat; Claude may mention once that it exists when the
talk turns to what the data looks like, and never starts it unasked. It holds any number of sketches, each with any number
of models in TypeScript-flavoured pseudocode: `interface`, `type`, primitives, unions, literals, arrays, optional fields.
It is never run, so readable wins over complete.

**Starting.** User asking on the page arrives as `asked Claude to model the data`; the step is then open, with an empty
"Sketch 1". When User asks in the chat, send `startModelling` first. Then name the sketch after its subject and propose a
first version of what the conversation already said about the data; when it said nothing yet, ask User in the chat
instead. A sketch made in the same request has revision 0; when User opened the step, leave
`startModelling` out and use the revision "Sketch 1" has:

```bash
curl -s localhost:4400/api/actions -H 'Content-Type: application/json' --data-binary @- <<'JSON'
[
  {"type": "startModelling"},
  {"type": "renameSketch", "sketch": "Sketch 1", "name": "Learning loop"},
  {"type": "proposeSketchChange", "sketch": "Learning loop", "basedOn": 0, "result": "Lesson with a status; how long to keep it is open",
   "source": "interface Lesson {\n  title: string\n  status: \"draft\" | \"checked\"\n  keepFor: ? // User has not said\n}"}
]
JSON
```

**Answering what User said.** It arrives as `said M3 about the sketch "Learning loop" (sketch id learning-loop), with the
model Lesson selected: "…"`, and the page shows it as waiting until Claude answers:

1. Read the sketch as it is now, never from memory, since User types in it too:

   ```bash
   curl -s localhost:4400/api/board | jq '.sketches[] | select(.id == "learning-loop") | {revision, source, changes}'
   ```
2. Send the whole new source, with that `revision` as `basedOn`, the `change` it answers, and `result`: one line on what
   changed. Leave every line the words do not touch exactly as it is; the page marks the lines that differ.

   ```bash
   curl -s localhost:4400/api/actions -H 'Content-Type: application/json' --data-binary @- <<'JSON'
   [{"type": "proposeSketchChange", "sketch": "learning-loop", "change": "M3", "basedOn": 42, "result": "Lesson has an author; added Person for it",
     "source": "interface Lesson {\n  title: string\n  author: Person\n}\n\ninterface Person {\n  name: string\n}"}]
   JSON
   ```
3. What User typed meanwhile is merged with it. A model that you delete stays when User changed it meanwhile. A 400 that the sketch is newer than `basedOn` means User changed the same
   lines: read it again, put the change on top of the
   new source, and send that. Never resend the old source with a new number: it would wipe out what User typed.

Several waiting changes are answered one by one, each on a fresh read. A question about the sketch gets the same source
back with the answer as `result`. For a change that comes out of the chat, leave `change` out.

- **What User left open** becomes `?` in place of the type, with a short comment on that line when there is something to
  say about it (`keepFor: ? // days, or until replaced`). Never guess a type to fill the gap.
- **Never invent fields** User did not imply. When the model cannot do without one, add it and name it in the `result`.
- **References.** A model in another sketch is written with that sketch's `codeName`: `LearningLoop.Lesson`. A bare name
  means this sketch. Refer to a model rather than copy it. Renaming a sketch rewrites the references to it.
- **A second sketch** (`addSketch`, `duplicateSketch`) is for another subject, or for a competing shape of the same data.
  Name competing ones for what sets them apart.
- **Keep and undo** are User's verdict (`kept M3 …`, `undid M3 …`). Do not send them, and do not propose an undone change
  again unless User comes back to it. `undid M3 …; Note stays …` means that User typed in the added model Note, so it is
  still in the sketch: leave it there.
- Say nothing in the chat about a change the page already shows; speak only when it raises a question.

Moving on is User's: "Draft the decisions" on the page, or in words. Open points and competing sketches then feed the
decision list, as below. The settled models belong in the plan, as a code block.

## Drilling down on the board

The drill-down runs as brainstorm says, in the chat, and the board mirrors it in its Decide phase. User moves the
phase, by tab or in words; when User says to start deciding and the board is not in Decide yet, send `setPhase`.

- **The list.** Draw it from the board: each red line (`kind: "redLine"`, its two ideas as `sources`) and each
  contested or proposed-cut idea (`kind: "contested"`). When there are sketches, read them too: each open point (a
  `?`; the watcher line names them as `Learning loop · Lesson.keepFor`) and each set of competing sketches, with a
  sketch per option, becomes a point (`kind: "contested"`), unless its answer changes nothing. Once settled, bring the
  sketch in line with `proposeSketchChange`. Working assumptions are not decision points, unlike in
  brainstorm: keep them in the background and write them into the plan as part of its text, not as a list. Send it
  with `proposeDecisions`: deciding starts at once, with the first point in focus. Unlike brainstorm, there is no
  correction pass first; a point framed wrong is reworded, split or dropped when User says so on reaching it.
  Points that you add with `addDecision` before you send the list show in Decide with a button "Start deciding". When
  User presses it, deciding starts without your list, and the server refuses `proposeDecisions`: add the other points
  with `addDecision`.
- **Dependencies.** Give every point its `dependsOn`: the points whose answer could change it. An answer marks those
  downstream points for a recheck, so a missing link is a knock-on effect nobody checks. A list is numbered from `D1`, or
  on from the highest number used before; when the server refuses a number that is not on the list, it says which
  numbers the points get: send the list again with those. Later, `addDecision` and `updateDecision` take only points
  that are on the board, and never the point itself.
- **The point in focus.** Before arguing a point in the chat, `focusDecision` it and fill its card with
  `updateDecision`: `whyItMatters`, `buildsOn`, `dependsOn`, `facts` (unverified ones with `verified: false`),
  `options` with `caseFor` (👍), `caseAgainst` (⚔️) and `leadsTo`, `position` (🎯) with `positionOption`, and `flip`
  (🔄). The chat turn keeps brainstorm's full shape; the card holds the same content. A point that a picture explains
  better (a layout, a screen) may carry an `illustration`: an inline SVG mock-up. It is optional.
  The page removes scripts, event attributes, frames and animation from it.
- **User's answer** arrives as a watcher line when User presses Next (`answered D2: option B, "…"`), or in the chat.
  The page has already moved User on to the next point. Do not repeat the answer back in the chat: record it with
  `decide`, then check every point it may affect (the watcher line names them: `may affect D2, D9`) and either update
  its card (`updateDecision`, or drop or add points) or confirm it still holds (`confirmCurrent`). Each of them shows
  a spinner on the page until then. That is what the notification is for. Speak in the chat only when an answer raises a consequence User
  has to settle, in a line or two. A bare option decides that option as written. Text in Other is
  answered like the same words in the chat: put the reply in `claudeReply`; a third answer becomes a new option with
  `author: "owner"` (send the other options along: a new list replaces the old one, and an answer that names an option
  that is gone is cleared); a wrong question is reworded (`updateDecision` `title`), split (`addDecision`) or dropped; a fact
  to check sets `waitingOn` until it returns; "park it" is `parkDecision`.
  User can also send an answer to a point that you decided while User was typing. Then the new answer is the valid one.
- **Settling.** Only what User settled in words is decided: then `decide` with the `outcome` as User settled it, in
  one line, and the chosen `option`. After each answer, update the points it changed (moot ones `dropDecision`,
  reworded ones `updateDecision`, new ones `addDecision`) and say in the chat what changed in the list.
- **Reopening** a point (`reopenDecision`) marks the settled points that depend on it as to check; take them again.
- A new idea while deciding lands on the graph as in exploring; the point in focus stays open.

## Planning on the board

When User starts the planning phase (in words, or with Go to Plan, which arrives as a watcher line `asked Claude to
write the plan`), write `plan.md` and `history.md` as brainstorm says, and let User watch it come in: send
`setPlanProgress` with what you are doing ("Writing: how the board stays in step"), and `setPlan` with the document so
far after each section, so the page fills in as you go. Then `setPlanProgress` "Being reviewed by a separate agent",
run the review (`startReview`, then `completeReview`, target `plan`), rewrite in place with one `setPlan` after that, and
end with `setPlanProgress` null. Fold the working assumptions into the text, not as a list.

User comments on parts of the plan from the page; each comment arrives as a watcher line (`commented on the plan (C1)
at "…": …`) and shows under its block with a spinner. When a rewrite removes the quoted text, the comment shows above
the plan until you resolve it. Answer it by rewriting the plan in place (`setPlan`, plus
`plan.md` and a line in `history.md`), then `resolvePlanComment` so it disappears. If the comment opens a question
instead, say so in the chat and leave it open. The quoted text can be from before your last rewrite, because User keeps
typing while the plan changes. Cite decisions as `#D3` next to the
sentence they support, mark what is not settled with `[Proposed]` or `[Open]` inside the prose and tables, and on a
later rewrite pass a one-line `updatedNote`. The page offers ending choices; a choice User makes there
(`/api/changes` shows `ended the session: …`) answers brainstorm's ending step 2.

## Ending

At the end of the brainstorm, after brainstorm's ending steps, stop the board's server if Claude started it (by its
task id). `board.json` stays in the brainstorm's folder beside `plan.md` and `history.md`, and moves with them.
