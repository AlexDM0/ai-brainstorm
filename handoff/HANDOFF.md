# Brainstorm board: handoff for a prototype

This folder hands over the design of the brainstorm board so that another agent can build a first prototype. It holds
the artboards and everything that was decided in the design discussion of 2026-12-18. Nothing has been built yet,
apart from two throwaway proofs described at the end.

Read this file first, then look at the artboards in the order of `artboards/INDEX.md`.

## What is in this folder

| Path | What it is |
| --- | --- |
| `HANDOFF.md` | this file: the goal, the decisions, the open points |
| `artboards/INDEX.md` | every frame, in reading order, with its caption |
| `artboards/renders/` | one PNG per frame, rendered in headless Chrome |
| `artboards/frames/` | the HTML source of each frame, plus `canvas.json` (the layout and captions of the canvas). The frames were made for the artifact's canvas and have not been opened on their own; trust the renders |
| `artboards/generate.mjs` | the script that produced the frames; it holds the shared styles and the example content |
| `reference/brainstorm-v2-SKILL.md` | the brainstorm skill the board serves: how a session runs, in words |
| `reference/design-system-tokens.css` | the tokens of forge and Gaia's design system, as used in the artboards |
| `reference/graph-library-research.md` | why d3-force was chosen and what it leaves to write by hand |

The artboards also exist as a claude.ai artifact, "Brainstorm board: the three phases". The files here are a copy of
it, so the prototype does not depend on the artifact.

## The goal

The owner brainstorms with Claude by voice or text. Today that is one long chat, which makes it hard to keep track of
what was said, what is still open and where it is heading. The owner also found that the brainstorm skill "goes into
decisioning quickly" and reads as a list, where a good session is a discussion in which both sides build on each
other's ideas.

The board is a page that runs beside the conversation and shows its state: the ideas and how they connect, what was
set aside, the decisions, and finally the plan. The conversation stays in the Claude session. The board is where the
result becomes visible and where the owner can act on it directly.

The owner's words on what the session is for: "I'm not looking for affirmation. I'm looking to deliver the best
product or the best result from our brainstorm session."

## How a session runs

A session has three phases. Only the owner moves it from one to the next; Claude may point out once that it seems
time.

1. **Explore.** The owner dumps ideas. Claude ties them together, highlights aspects, adds its own ideas, shows how
   things fit and challenges some. There are no decisions and no numbering yet. What both sides build on without
   confirming it is a working assumption, not a decision.
2. **Decide.** The open tensions and contested ideas become a list of decisions, taken one at a time. Each one is
   argued with context, checked facts and the case for and against each option.
3. **Plan.** The decisions become a finished design document.

`reference/brainstorm-v2-SKILL.md` describes the same session in full, as instructions to Claude. The board must not
contradict it. The skill does not mention the board yet.

## The board, phase by phase

The artboards are the specification of the screens. This section says what they mean and what was decided about them.

### Explore

- **A floating graph of balloons.** Each idea is a pill-shaped balloon. The graph is force-directed: balloons float
  and settle, and the densest part of the graph is the concept the session is heading towards.
- **Authorship by colour.** A balloon is the owner's (blue) or Claude's (orange). See "Colours" below.
- **Two kinds of link.** A plain line means "builds on". A red dashed line means "pulls against": a tension between
  two ideas. Tensions are what later become decisions.
- **A pin** marks an idea the owner names as central by hand.
- **Clusters** group balloons by subject. A cluster can be folded into one balloon, unfolded, or drilled into so that
  it fills the graph area, with a way back.
- **An arrival strip** under the graph holds ideas that were just said and are not yet placed. The owner pulls one
  into the graph or dismisses it.
- **Holding lists beside the graph, outside it:** Out of scope, Parked and Settled. A balloon that leaves the graph
  goes to one of these lists. It is preserved, and can be restored with its former links.
- **Keys act on the hovered balloon:** `O` out of scope, `P` parked, `S` settled, plus pin and undo. The keys are
  written out in one place only, the panel behind `?`.
- **Cutting a balloon that others build on** shows what goes with it, and Claude's objection if it has one, with
  "Keep" and "Cut anyway".
- **Claude can propose a cut.** The balloon is dimmed with a dashed outline until the owner accepts or refuses.
- **Correcting a balloon:** renaming a misheard label and merging two duplicates. Dictation makes this common.
- **Find by typing** jumps to a balloon.
- **Moving to Decide:** Claude proposes the list of decisions. Each comes from a red line or a contested idea, and the
  working assumptions form one group. The owner rewords, merges, drops or adds points, then starts.

### Decide

- **A decision list on the left** with a count. The first number counts points that are decided or dropped, the
  second counts every point raised. The working assumptions count as one point, "A".
- **One decision in focus,** as a card with: why it matters, what it builds on, what depends on it, the facts checked
  (and which are unverified), the options with their case for, hardest case against and what each leads to for later
  decisions, Claude's position, and what would flip that position.
- **The answer area is one button per option, plus "Other".** "Other" is a free text field that takes any answer:
  an amendment ("A, but ..."), a third option, "the question is wrong", "give me more options", "check this fact
  first" or "park it". There are no dedicated controls for these cases: the owner removed an earlier "Not these"
  menu and an "A, but ..." button. In the artboards the keys are `1 2 3` to choose an option and `/` to type in
  Other.
- **No voice control in the page.** Dictation is an external tool that types into the field like a keyboard.
- **What Claude does with an answer in Other:**
  - a third answer becomes option C on the card, in the owner's colour, argued like A and B before it is settled;
  - a wrong question is reworded, split in two or dropped, and the decision list changes;
  - a missing fact puts the card in a waiting state while Claude checks it, and the owner can move on meanwhile;
  - a parked decision stays in the list as parked and becomes an open point of the plan.
- **An answer can change the other decisions.** After each answer the list is shown again with what changed: points
  that became moot, were reworded or were added. This is why the phase has to be interactive and not a form.
- **Working assumptions are confirmed in one pass:** a short list with a reason each, "Confirm" for all that are
  ticked, and "Pull out" to make one a decision of its own or fold it into an existing one.
- **Reopening a decided point** marks the decisions built on it as needing another look, and the count goes back.
- **A new idea during Decide** lands as a balloon in the small graph and the arrival strip. The decision stays open.
- **The small graph on the right** shows where the decision in focus comes from.

### Plan

- **The plan is a finished product, not a record of the session.** The owner's words: "a good structured explanation
  of how it works, like a good readme or a feature design document. The decisions are important, but they should be
  the fuel of the feature", and "less process of how we got there and more final result that can be built on".
- The document explains the thing designed, with diagrams and tables where they help. Decisions are cited as `#n`
  next to the sentence they support, and listed beside the document. A citation opens the decision's one-line reason
  and a way to reopen it in Decide.
- Points that are Proposed or Open are marked inside the prose and tables, so a builder sees what is not settled.
- After a late change the document is rewritten in place. It carries no "changed since" notes and no struck-through
  text; the history is kept elsewhere, with one quiet mark that the plan was updated.
- Out of scope, later and open risks close the document.
- Ending the session offers what to do with the result: keep it, move it into a project's documents, or hand it to a
  build session.

## How the board is tied to the Claude session

This was discussed at length and settled as follows.

- **A small local server owns the board.** It keeps the whole state in one file, `board.json`. That file is the single
  source of truth. The page reads and changes the board through the server.
- **Claude changes and reads the board through the server's HTTP API,** with ordinary requests from its shell. There
  is no command-line tool for Claude.
- **No event log, no second state file, no file watcher.** An append-only log as the state was rejected ("I don't
  think I'd want an event only log"), and so were two files, one written and one watched.
- **Claude is not told when the owner changes the board.** The owner says so in the conversation ("I'll just tell you
  if I manually change the board"), and Claude then reads the board through the API before it answers. A prototype
  can make this cheap with one request that returns the current board, or what changed since a given revision.
- **A small MCP endpoint inside the same server** was raised as a later step, so that Claude gets tools instead of
  raw requests. It is not part of the first prototype.
- **The page updates live** when the board changes, whether Claude or the owner changed it. How (polling,
  server-sent events, a socket) is for the builder to choose.

The first prototype has to show one thing above all: the owner talks, Claude changes the board through the API, and
the page changes without a reload; and the reverse, the owner presses a key on a balloon, tells Claude, and Claude
sees it.

### What was tried and set aside

- **An inline widget in the chat:** Claude cannot read its state back.
- **A claude.ai artifact with its shared database:** state can be shared, but the page cannot push into the session.
- **An MCP App** (`@modelcontextprotocol/ext-apps`): a view that posts a message into the chat. The Claude Code
  command line does not render MCP Apps, and the server held its state in memory, which the owner found "not a great
  success". The proof's server passed a protocol test on its own; its view was never seen running in a host.

## Technology

- **d3-force with plain TypeScript and own HTML elements for the balloons.** No React ("it does not have to be in
  react if you deem it overkill"), no graph framework. The reasons are in `reference/graph-library-research.md`.
- What d3-force leaves to write by hand: collision for pill shapes (about 40 lines), folding and unfolding clusters,
  and stable live changes: keep one simulation running, give a new balloon a starting position near what it links to,
  and restart at a low alpha so the graph does not jump when something is added or removed.
- Nothing from the research was run in a browser. The first thing to prove is that adding and removing balloons live
  leaves the rest of the graph calm.
- The owner's conventions apply to all code: every identifier gets a full descriptive name with no abbreviations,
  comments only where a non-obvious reason would be lost, English everywhere.

## Look

- **The board is drawn in forge and Gaia's design system:** pure neutral greys, Inter with Newsreader for headings,
  solid orange `#fa5f01` for the one main action on a screen. `reference/design-system-tokens.css` holds the tokens.
  The design system itself lives in the forge repository and is not a dependency of this one; the prototype takes
  the tokens and redraws the few components it needs.
- **Colours, the one approved departure:** authorship uses the business and IT colours of the owner's blueprint
  project, as soft fills with dark ink.

  | | Fill | Ink | Border | Tint |
  | --- | --- | --- | --- | --- |
  | Owner, blue | `#BCDCFF` | `#153F73` | `#7FB4EC` | `#F7FBFF` |
  | Claude, orange | `#FFC894` | `#6E3900` | `#EB9A55` | `#FFF9F2` |

  Dark theme: owner `#8EC4FF` with ink `#0B2A50` and border `#6AB0FF`; Claude `#FFB566` with ink `#472200` and
  border `#FF9F3D`.
- **Three further departures the artboards make,** all so that orange means "Claude" and nothing else: tension lines
  are the error crimson, dashed; a highlighted balloon gets a dark ring, not the orange selection ring; the decision
  card is a plain card, not the orange-tinted decision ground.
- **Low cognitive load:** overview first, details fold away, no explanatory sentences inside the screens, shortcuts
  only behind `?`. The identity must read as a product, not a developer tool and not playful.
- **Components the board needs that the design system lacks:** balloon, typed link, cluster outline, holding-list
  row, decision card, option card, own-answer field, decision list with state marks, citation popover.

## Open points

These were raised and not settled. The builder should not decide them silently; ask the owner.

- **The name.** "Board" is a working name.
- **Where the small graph goes in Decide.** The artboards shrink the graph to a corner. Whether that keeps enough of
  the picture is unproven.
- **Going back from Plan to Explore.** Decide has "Back to exploring"; Plan only reopens single decisions.
- **How Claude learns of the owner's changes** beyond being told. Being told is the decision for now; it may prove
  too easy to forget.
- **Where a session's files live** and how a finished plan moves into a project.
- **Whether the board becomes part of forge or Gaia.** For now it stands alone, in this repository.

## What is not verified

- The artboards were rendered frame by frame in headless Chrome and checked for overlaps and clipped text. The canvas
  as a whole, with frame placement, row titles and captions, was not seen by the agents that made it.
- Nothing about the graph's behaviour is proven; see "Technology".
- The brainstorm skill in `reference/` has not been run in a real session yet.

## Scope of the first prototype

Suggested, not decided: the Explore phase only. A server with `board.json` and its API, a page with the floating
graph, the two colours, the two kinds of link, the holding lists and the keys, and live updates in both directions.
Decide and Plan follow once the owner has used Explore in a real session.
