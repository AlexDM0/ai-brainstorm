<div align="center">

<img src="docs/app-store/icon.svg" width="128" height="128" alt="Brainstorm Board icon">

# Brainstorm Board

**Think out loud. Watch it take shape.**

Developer Tools · Productivity · Made for Claude Code

<br>

```bash
./setup.sh
```
<sub>↑ the GET button</sub>

<br>

| Ratings | Age | Category | Price | Size |
| :---: | :---: | :---: | :---: | :---: |
| **New**<br><sub>not yet rated</sub> | **4+**<br><sub>years old</sub> | **🧠**<br><sub>Productivity</sub> | **Free**<br><sub>forever</sub> | **392 KB**<br><sub>plus node_modules</sub> |

</div>

<br>

## Preview

<table>
  <tr>
    <td width="50%"><img src="docs/app-store/explore.png" alt="Explore: ideas as balloons, grouped in clusters, with the possibilities row underneath"></td>
    <td width="50%"><img src="docs/app-store/decide.png" alt="Decide: one decision at a time, with Claude's case for and against each option"></td>
  </tr>
  <tr>
    <td align="center"><b>Explore</b><br><sub>Every idea becomes a balloon. Clusters, tensions and alternatives draw themselves.</sub></td>
    <td align="center"><b>Decide</b><br><sub>One point at a time, with the strongest case for, the hardest case against, and Claude's view.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/app-store/plan.png" alt="Plan: the plan document with citations back to the decisions"></td>
    <td width="50%"><img src="docs/app-store/explore-dark.png" alt="Explore in dark mode"></td>
  </tr>
  <tr>
    <td align="center"><b>Plan</b><br><sub>The plan writes itself while you watch, cites every decision, and is reviewed by a second agent.</sub></td>
    <td align="center"><b>Dark mode</b><br><sub>Auto, Light or Dark. It remembers.</sub></td>
  </tr>
</table>

## Description

A brainstorm with Claude is a conversation, and conversations scroll away. Brainstorm Board sits beside it as a live
page and keeps the picture in front of you: what has been said, how the ideas lean on each other, and what is still
open.

**Explore.** Talk freely. Every idea the conversation takes in floats up as a balloon, grouped into clusters by subject.
Arrows show what builds on what, red dashes show tensions, and dotted lines tie research back to the ideas it
concerns. Ideas that were mentioned but not yet adopted wait in a ranked possibilities row along the bottom.

**Decide.** When you are ready, Claude turns the tensions into a numbered list of decisions. Each card carries why it
matters, the facts behind it, every option with its strongest case for (👍), its hardest case against (⚔️) and what it
leads to (→), Claude's own position, and what would flip it (🔄). Click an option, or type your own, and press Next.
Claude rechecks every decision that depends on your answer, and a spinner shows which ones are still being looked at.

**Plan.** Press Go to Plan and the plan document fills in section by section. Every sentence that rests on a decision
cites it, anything unsettled is marked Proposed or Open, and a separate agent reviews it before it is done. Comment on
any paragraph right on the page; Claude rewrites it in place.

<details>
<summary><b>more</b></summary>

<br>

- **Built for the left hand.** Every shortcut sits under your left hand, so your right can stay on the mouse. `D` out
  of scope, `A` park, `X` delete, `C` pin, `E` rename, `G` merge, `F` fold, `Z` undo, `1` `2` `3` to switch phases.
- **Research on demand.** Ask in the chat and Claude sends a research agent off in the background. When it is back,
  the findings join the graph, checked for accuracy by a second agent.
- **Only wakes Claude when you ask.** A tiny watcher wakes Claude only when you press a button that asks for something.
  Ordinary edits cost no tokens.
- **Calm layout.** A physics layout keeps clusters apart and curves every edge around the balloons in its way, the way
  vis.js does it.
- **One file of truth.** The whole session is one `board.json` beside the plan. Move the folder and the brainstorm
  moves with it.

</details>

## What's New

**Version 0.1** · December 2026

- Explore, Decide and Plan, switchable with `1` `2` `3`
- The possibilities row: the ten ideas worth adopting next, ranked, drag to reorder
- Decision cards with clickable options and a recheck spinner for downstream decisions
- The live plan view with citations, review marks and comments
- Research nodes on the graph, with a separate accuracy check
- Light and dark themes
- `brainstorm`, a command you can run anywhere, and `./setup.sh` to install it

## Ratings & Reviews

<div align="center">

**No ratings yet.**<br>
<sub>Run <code>/brainstorm-interactive</code> in any Claude session and be the first.</sub>

</div>

## App Privacy

<table>
  <tr>
    <td align="center" width="80">🔒</td>
    <td><b>Data Not Collected</b><br><sub>Everything runs on <code>localhost</code>. The board lives in a <code>board.json</code> in your own
    brainstorm folder, and your theme in <code>user-preferences.json</code> next to the server. Nothing leaves your
    machine except what you already say to Claude.</sub></td>
  </tr>
</table>

## Information

| | |
| --- | --- |
| **Provider** | Alex de Mulder |
| **Size** | 392 KB of source, plus its dependencies |
| **Category** | Developer Tools |
| **Compatibility** | macOS with Bun 1.2 or later and Claude Code (Linux untested) |
| **Languages** | English |
| **Price** | Free |
| **In the box** | The board server, the `brainstorm` command, and the `brainstorm` and `brainstorm-interactive` Claude skills |

<br>

---

<br>

## Setup

```bash
./setup.sh
```

It checks Bun, runs `bun install` and `bun link` (which puts the `brainstorm` command on the PATH), and symlinks the two
Claude skills in `skills/` into `~/.claude/skills`, so every Claude session can use them:

- `brainstorm`: the brainstorm itself, in the chat (`/brainstorm`).
- `brainstorm-interactive`: the same brainstorm with this board beside it (`/brainstorm-interactive`).

The skills stay owned by this checkout: a `git pull` updates them. The `claude` skills repository lists both in its
`skills.json` ignore list, so its `install.sh` leaves them alone. A skill already in `~/.claude/skills` under the same
name is moved to `~/.claude/backups/brainstorm-setup/` first. `./setup.sh --instruct-only` shows what it would do.

## Running the board

```bash
brainstorm serve sessions/my-topic.json --port 4400 --topic "Which statistics should the system collect?"
```

The board opens on <http://localhost:4400>. The state lives in one file, `board.json` in the current folder unless
another path is given. `--port` defaults to 4400. `--topic` is used only when the file does not exist yet.
`brainstorm help` lists the commands and names this folder.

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
an error answers 400 with `{ "error": "..." }`.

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

### Deciding and planning

Decisions are named `D1`, `D2`, … in the order raised and never reused; the working assumptions are one group, `A`.

| Action | Fields | Effect |
| --- | --- | --- |
| `setPhase` | `phase` (`explore`, `decide`, `plan`) | Switches the page; the owner's tabs do the same |
| `proposeDecisions` | `decisions`: a list of decision contents | Claude's list; deciding starts at once with the first point in focus |
| `addDecision` | decision content | A new point, with the next number |
| `updateDecision` | `decision`, any decision content, `state` | Fills in or changes a point |
| `dropDecision`, `parkDecision` | `decision` | |
| `removeDecision` | `decision` | Takes a point off the list entirely, for one that should never have been a decision |
| `requestDecisionList` | | The owner pressed "Draft the decisions"; the page waits until Claude sends `proposeDecisions` |
| `startDeciding` | | The owner accepts the list; proposed points become open |
| `focusDecision` | `decision` | The point in focus on the page |
| `answerDecision` | `decision`, `option` and/or `text` | The owner's answer: an option key, or anything typed in Other |
| `decide` | `decision`, `outcome`, `option` | Claude records the point as settled; `outcome` is the one-line reason the plan cites |
| `reopenDecision` | `decision` | Opens it again; settled points that depend on it are marked to check |
| `confirmAssumptions` | `indices` | The owner confirms working assumptions by position |
| `pullOutAssumption` | `index` | The owner pulls one out to decide on its own |
| `commentOnPlan` | `blockIndex`, `excerpt`, `text` | The owner's comment on one part of the plan (a request: it wakes Claude) |
| `resolvePlanComment` | `comment` | Claude handled it, and it disappears |
| `setPlan` | `markdown`, `updatedNote` | The plan document; `#D3` cites a decision, `[Proposed]` and `[Open]` mark what is not settled |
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

`POST /api/undo` undoes the owner's last change; the page uses it for `Z`.

## On the page

Every shortcut sits under the left hand, so the right hand can stay on the mouse. Keys act on the balloon under the
pointer; `` ` `` (or `?`) lists them. `D` out of scope, `A` park, `X` deletes it from the board altogether, `C` pin, `E` rename, `F` fold a cluster,
on a cut Claude proposes, `D` accepts it and `V` keeps it, `T` on an arrival pulls it in, `R` on a list row restores it, `Z`
undoes. Click selects, Shift-click selects a second, `G` merges the second into the first. Typing with no balloon under
the pointer finds one. Balloons can be dragged.

Drag the background or scroll to pan; pinch, or scroll with Ctrl or Cmd held, to zoom; `W` fits everything back in
view. The holding lists sit folded in the top-right corner; click them or press `Q` to open them. The legend in the
bottom-left corner folds away. `1` `2` `3` switch to Explore, Decide and Plan; in Decide, `Tab` types in Other.

## Watching for the owner's changes

The board's history marks each entry as a `change` (an edit) or a `request` (the owner pressing a button that asks
Claude to act; today only "Draft the decisions"). `brainstorm watch [port]` polls the board every two seconds
and prints one line per request, and nothing for edits. Run under Claude Code's `Monitor` tool, it wakes Claude only
when asked.

## Checks

```bash
bun run typecheck
```


## Not in this prototype

Drilling into a cluster, a page-drafted decision list (the list waits for Claude), and an MCP endpoint. The undo history is kept in the
server's memory and is lost on restart.
