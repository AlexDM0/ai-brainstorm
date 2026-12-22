<p align="center">
  <img src="docs/app-store/icon.svg" width="112" height="112" alt="Brainstorm board icon: five idea balloons joined by curved lines on an orange rounded square">
</p>

<h1 align="center">Brainstorm board</h1>

<p align="center">
  <b>Think out loud. Watch it take shape.</b><br>
  Brainstorm with Claude in the chat while a live page beside it draws the ideas, turns the tensions into decisions,
  and writes the plan as you settle them.
</p>

<div align="center">
<table>
  <tr>
    <td align="center"><sub>SKILLS</sub><br><b>2</b><br><sub>for Claude Code</sub></td>
    <td align="center"><sub>CLI</sub><br><b>Bun</b><br><sub>+ TypeScript</sub></td>
    <td align="center"><sub>RUNTIME DEPENDENCIES</sub><br><b>2</b><br><sub>d3-force · marked</sub></td>
    <td align="center"><sub>BOARD</sub><br><b>1 page</b><br><sub>live on localhost</sub></td>
    <td align="center"><sub>PHASES</sub><br><b>3 + 1</b><br><sub>explore · (model) · decide · plan</sub></td>
  </tr>
</table>
</div>

<br>

<p align="center">
  <img src="docs/app-store/explore.png" width="100%" alt="Explore: the ideas of a brainstorm on onboarding new engineers as balloons in five clusters (People, Progress, First contribution, Environment, Knowledge), with arrows for what builds on what, red dashes for tensions, a research node tied in by dotted lines, and a ranked possibilities row along the bottom">
</p>

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/app-store/decide.png" width="100%" alt="Decide: the decision list on the left with D3 settled, and the card for D1, Must the first PR land in week one?, with why it matters, what depends on it, a checked fact, and three options each with a case for, a case against and what it leads to; Claude's pick is marked on option B">
    </td>
    <td width="50%" valign="top">
      <img src="docs/app-store/plan.png" width="100%" alt="Plan: the plan document marked as reviewed by a separate agent, with #D1 and #D3 citations, Proposed and Open marks in the text and in a table, and the decisions it rests on listed beside it">
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/app-store/explore-dark.png" width="100%" alt="The same Explore view in dark mode">
</p>

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/app-store/model.png" width="100%" alt="Model, as code: the sketches on the left, the sketch Onboarding plan in the middle as colour-coded pseudocode with a line Claude proposes marked in orange, a type that is not modelled yet and an open point, and on the right the changes said so far, two kept and one with Keep and Undo">
    </td>
    <td width="50%" valign="top">
      <img src="docs/app-store/model-map.png" width="100%" alt="The same sketch as a map: every model a card, with lines to the models it refers to, and a dashed card for a model from another sketch">
    </td>
  </tr>
</table>

## About

A brainstorm with Claude is a conversation, and conversations scroll away. After an hour nobody can say which ideas
were taken in, which two were pulling against each other, or what was quietly dropped, and the plan at the end is
written from a context window that has been compacted twice.

The brainstorm board keeps that picture on a page beside the chat. You talk as you would anyway. Claude keeps the board
in step through a small HTTP API, and you move things around on it with the left hand while the right stays on the
mouse. When the exploring is done, the open tensions become a numbered list of decisions you click through, and the
settled decisions become a plan that cites every one of them.

## Highlights

**Ideas become balloons only once they are taken in.** What the conversation adopts goes on the graph, grouped into
clusters by subject. What was said but not taken in waits in the possibilities row: ten at most, ranked, drag to
reorder. Arrows show what builds on what, red dashes show tensions, and alternatives are marked as a choice.

**Sketch the data, if you want to.** Ask for the Model step and a tab appears between Explore and Decide. Say or dictate
what the data looks like and Claude models it, or type it yourself as TypeScript-flavoured pseudocode: `interface`, `type`,
primitives, unions. It is never run, only coloured and checked as you type, with a one-click fix for most slips. Claude's
changes come in marked, to keep or undo, and never overwrite what you are typing.

**One model, two views, many sketches.** Switch a sketch between code and a map of its models. Keep as many sketches as you
like, compare them side by side, and let one refer to a model in another, as `LearningLoop.Lesson`. Every `?` you leave open
goes along to the decision list.

**Every decision argued in full.** Each card carries why it matters, the facts behind it, and every option with its
strongest case for (👍), its hardest case against (⚔️) and what it leads to (→), then Claude's position and what would
flip it (🔄). Click an option or type your own, and press Next.

**Answers ripple downstream.** Decisions name what they depend on. An answer marks every decision downstream for a
recheck, and a spinner shows which ones Claude is still looking at.

**A plan you watch being written.** Go to Plan and the document fills in section by section. Every sentence that rests
on a decision cites it as `#D3`, anything unsettled is marked Proposed or Open, and a separate agent reviews it before
it is done. Comment on any paragraph from the page; Claude rewrites it in place.

**Research that checks itself.** Ask in the chat and Claude sends a research agent off in the background. The findings
join the graph as a node tied to the ideas they concern, after a second agent has checked them against their sources.

**Only wakes Claude when you ask.** A watcher polls the board without spending tokens and wakes Claude only when you
press a button that asks for something, like Draft the decisions or Next, or say something about a data sketch. Ordinary
edits on the board cost nothing.

**A calm layout.** A physics layout keeps clusters apart and routes every edge around the balloons in its way, with a
hidden control point per edge the way vis.js does it. Zoom out far enough and clusters fold into one balloon each.

## How it works

| Part | Runs as | Does |
|---|---|---|
| **You** | yourself | Talk, move balloons, click options, press Next, comment on the plan. |
| **`brainstorm` skill** | your Claude Code session, with `/brainstorm` | The brainstorm itself: exploring, drilling down and planning, in the chat. Works without the board. |
| **`brainstorm-interactive` skill** | your Claude Code session, with `/brainstorm-interactive` | The same brainstorm, plus starting the board and keeping it in step through the API. |
| **Board server** | `brainstorm serve` | Owns `board.json`, applies every change atomically, pushes it to the page over server-sent events. |
| **Watcher** | `brainstorm watch`, under Claude Code's `Monitor` | Wakes Claude only for your requests. |
| **Research and review agents** | background subagents | Look things up, and check the research and the plan for accuracy. |

The whole session lives in one `board.json` beside `plan.md` and `history.md`, in the brainstorm's folder. Move the
folder and the brainstorm moves with it; `brainstorm serve` on that file picks it up again. Boards from earlier versions
still open, and a damaged file is reported and left as it is, never overwritten.

## Get started

### 1. Install once

```sh
cd brainstorm
./setup.sh
```

It offers to install Bun if it is missing, runs `bun install`, links the `brainstorm` command onto your PATH, and
symlinks both skills into `~/.claude/skills`, so every Claude Code session can use them. A skill already there under
the same name is moved to `~/.claude/backups/brainstorm-setup/` first. `./setup.sh --instruct-only` shows what it
would do.

**Updating.** The skills are symlinks into this checkout, so a `git pull` updates them and the board in one go.

### 2. Start a brainstorm

Open Claude Code in any project and type:

```text
/brainstorm-interactive
```

Then say what you want to think through. Claude starts the board, tells you its address, and the balloons start
appearing as you talk. Press `1` `2` `3` to switch between Explore, Decide and Plan. Want to sketch the data first? Ask
Claude, or press `2` before there are decisions and choose **Model the data first**; Model then joins the tabs.

> [!TIP]
> Want the brainstorm without the board? `/brainstorm` runs the same session in the chat alone.

## Privacy

<table>
  <tr>
    <td width="33%" valign="top"><b>Localhost only</b><br><sub>The board is served on <code>localhost</code> and sends nothing anywhere: no telemetry. Its one outside request fetches the Inter and Newsreader fonts from Google Fonts.</sub></td>
    <td width="33%" valign="top"><b>Plain files</b><br><sub>The session is one <code>board.json</code> in the brainstorm's own folder; your theme is in <code>user-preferences.json</code> beside the server.</sub></td>
    <td width="33%" valign="top"><b>Your own Claude</b><br><sub>Everything Claude does here runs in your own Claude Code session and its subagents.</sub></td>
  </tr>
</table>

Downloads happen only at setup: `bun install` fetches the packages, and if Bun is missing `setup.sh` offers its
official installer.

## Information

<table>
  <tr>
    <td width="190"><b>Requires</b></td>
    <td>Bun (1.2 or newer), Claude Code; tested on macOS</td>
  </tr>
  <tr>
    <td width="190"><b>Runs in</b></td>
    <td>a browser tab beside your Claude Code session, served by <code>brainstorm serve</code></td>
  </tr>
  <tr>
    <td width="190"><b>Runtime dependencies</b></td>
    <td><code>d3-force</code> for the layout, <code>marked</code> for the plan and research</td>
  </tr>
  <tr>
    <td width="190"><b>Storage</b></td>
    <td><code>board.json</code> in the brainstorm's folder, by default <code>.claude/.evidence/brainstorms/&lt;date&gt;-&lt;topic&gt;/</code> in the project</td>
  </tr>
  <tr>
    <td width="190"><b>Page</b></td>
    <td>Explore · Decide · Plan, with an optional Model step after Explore, switched with the number keys; every shortcut under the left hand; light, dark or auto</td>
  </tr>
  <tr>
    <td width="190"><b>Status</b></td>
    <td>prototype; the design it was built from is in <code>handoff/</code></td>
  </tr>
</table>

## Further reading

- **[Reference](docs/reference.md)**: the `brainstorm` commands, the HTTP API Claude uses, the page's keys, the
  watcher, and what is not in the prototype yet.
- **[Constitution](CONSTITUTION.md)**: the rules the code follows, and where this repository differs from them.
