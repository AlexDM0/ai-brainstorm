# Artboard frames

Each frame is one use case of the board, in the reading order of the canvas: three rows, one per phase, each
read left to right. A frame smaller than a full screen is a close-up of the part that changes. A close-up's render
may carry empty white space below the frame; that is the render window, not the design.

## Explore

| Frame | Size | Render | Source | Caption |
| --- | --- | --- | --- | --- |
| Empty start | 1440×900 | [renders/ExploreEmpty.png](renders/ExploreEmpty.png) | [frames/ExploreEmpty.dc.html](frames/ExploreEmpty.dc.html) | Empty start: the topic, an empty board and empty holding lists. |
| Explore | 1440×900 | [renders/Main.png](renders/Main.png) | [frames/Main.dc.html](frames/Main.dc.html) | Explore. Blue = the user’s idea, orange = Claude’s, red dashed = pulls against. Bigger = more ideas build on it. Pin = marked central by hand. Orange dashes = Claude proposes to cut. Rework loops is hovered, with its keys. |
| Arriving ideas | 1440×420 | [renders/ExploreArrivals.png](renders/ExploreArrivals.png) | [frames/ExploreArrivals.dc.html](frames/ExploreArrivals.dc.html) | Arriving ideas: Escalation rate pulled into the board (Enter), Plan drift sent to out of scope (O), with undo. |
| Acting on a balloon | 1488×412 | [renders/ExploreKeys.png](renders/ExploreKeys.png) | [frames/ExploreKeys.dc.html](frames/ExploreKeys.dc.html) | One balloon, four keys: it leaves a dashed place behind, its row lands in the list with the count up, and a toast offers undo for a few seconds. Pinning keeps it on the board, drawn larger. |
| Cutting what others build on | 1056×830 | [renders/ExploreCutDependents.png](renders/ExploreCutDependents.png) | [frames/ExploreCutDependents.dc.html](frames/ExploreCutDependents.dc.html) | Cutting a balloon others build on: what hangs from it is dashed, the notice names it, and Claude objects in its own colour. |
| Claude proposes a cut | 440×290 | [renders/ExploreClaudeCut.png](renders/ExploreClaudeCut.png) | [frames/ExploreClaudeCut.dc.html](frames/ExploreClaudeCut.dc.html) | A cut Claude proposes, hovered: its reason and keep or cut. |
| Restoring from a list | 1440×560 | [renders/ExploreRestore.png](renders/ExploreRestore.png) | [frames/ExploreRestore.dc.html](frames/ExploreRestore.dc.html) | Restoring: hovering a row shows where it sat and what it touched; R puts it back. |
| Clusters | 1416×388 | [renders/ExploreClusters.png](renders/ExploreClusters.png) | [frames/ExploreClusters.dc.html](frames/ExploreClusters.dc.html) | A cluster folded into one balloon (F), open with its outline, and drilled into: it fills the board, outside ideas fade to names, Esc goes back. |
| Finding by typing | 720×520 | [renders/ExploreFind.png](renders/ExploreFind.png) | [frames/ExploreFind.dc.html](frames/ExploreFind.dc.html) | Typing jumps: a few letters, the match focused, the rest quiet. Enter keeps the focus, Esc clears. |
| Correcting a balloon | 952×268 | [renders/ExploreCorrect.png](renders/ExploreCorrect.png) | [frames/ExploreCorrect.dc.html](frames/ExploreCorrect.dc.html) | Added: dictation mishears, and ideas repeat. Rename in place (E); select two and merge (M), keeping both authors’ links. |
| Keyboard help | 720×520 | [renders/ExploreKeysHelp.png](renders/ExploreKeysHelp.png) | [frames/ExploreKeysHelp.dc.html](frames/ExploreKeysHelp.dc.html) | The ? panel: the one place the keys are written out. |
| Moving to Decide | 1440×722 | [renders/ExploreToDecide.png](renders/ExploreToDecide.png) | [frames/ExploreToDecide.dc.html](frames/ExploreToDecide.dc.html) | Moving to Decide: Claude turns red lines and contested ideas into questions, and the unconfirmed ground into one group. Hovering a row lights its source on the board. |

## Decide

| Frame | Size | Render | Source | Caption |
| --- | --- | --- | --- | --- |
| Decide: the decision in focus | 1440×1088 | [renders/Decide.png](renders/Decide.png) | [frames/Decide.dc.html](frames/Decide.dc.html) | D2 fully informed: why, what it rests on and what rests on it, checked facts with sources, both options with where they lead, Claude’s position, the answer. The count is decided and dropped over all raised. |
| The question is wrong | 1232×520 | [renders/DecideWrongQuestion.png](renders/DecideWrongQuestion.png) | [frames/DecideWrongQuestion.dc.html](frames/DecideWrongQuestion.dc.html) | The question is wrong, typed in Other: Claude proposes a split (or a rewording), and the list takes D2a and D2b. |
| An own option | 1440×900 | [renders/DecideOwnOption.png](renders/DecideOwnOption.png) | [frames/DecideOwnOption.dc.html](frames/DecideOwnOption.dc.html) | Neither A nor B: an answer typed in Other becomes option C in the user’s colour, argued like the others, and Claude’s position moves. |
| Decide: an own answer | 1440×1088 | [renders/DecideAnswer.png](renders/DecideAnswer.png) | [frames/DecideAnswer.dc.html](frames/DecideAnswer.dc.html) | An amendment typed in Other (“A, but …”), and Claude’s reply: where it agrees, what it still disputes, what the answer changes. |
| Decide: after the answer | 1440×924 | [renders/DecideAfter.png](renders/DecideAfter.png) | [frames/DecideAfter.dc.html](frames/DecideAfter.dc.html) | Settling D2 reshapes the list: D3 reworded, D4 dropped, D6 raised; 4 / 7. The red line resolves and Baseline first settles. |
| Waiting on a fact | 1440×1100 | [renders/DecideWaiting.png](renders/DecideWaiting.png) | [frames/DecideWaiting.dc.html](frames/DecideWaiting.dc.html) | Waiting on a fact, asked for in Other: the fact being checked, the options that rest on it, and a way to D6 meanwhile. |
| The fact arrives | 720×240 | [renders/DecideFactArrived.png](renders/DecideFactArrived.png) | [frames/DecideFactArrived.dc.html](frames/DecideFactArrived.dc.html) | The fact arrives: the row resolves and Claude says what it changed. |
| Assumptions in one pass | 1000×470 | [renders/DecideAssumptions.png](renders/DecideAssumptions.png) | [frames/DecideAssumptions.dc.html](frames/DecideAssumptions.dc.html) | The working assumptions, confirmed in one pass; one pulled out joins D5, the decision it belongs to. |
| A new idea while deciding | 452×452 | [renders/DecideNewIdea.png](renders/DecideNewIdea.png) | [frames/DecideNewIdea.dc.html](frames/DecideNewIdea.dc.html) | A new idea mid-decision lands on the board and in Arrived; D3 stays open. Explore it, then the phase control brings you back to D3. |
| A parked decision | 744×610 | [renders/DecideParked.png](renders/DecideParked.png) | [frames/DecideParked.dc.html](frames/DecideParked.dc.html) | Parking, typed in Other: the decision keeps its place with the pause mark and is not counted; the plan carries it as an open point. |
| Reopening a decision | 1000×640 | [renders/DecideReopen.png](renders/DecideReopen.png) | [frames/DecideReopen.dc.html](frames/DecideReopen.dc.html) | Reopening D1: it asks again, what rested on it is marked to check, and the count goes back from 5 / 7 to 4 / 7. |
| All decisions handled | 1440×640 | [renders/DecideDone.png](renders/DecideDone.png) | [frames/DecideDone.dc.html](frames/DecideDone.dc.html) | Every point handled: what is still Proposed or Parked is named, and the step to Plan. |

## Plan

| Frame | Size | Render | Source | Caption |
| --- | --- | --- | --- | --- |
| Plan | 1440×1496 | [renders/Plan.png](renders/Plan.png) | [frames/Plan.dc.html](frames/Plan.dc.html) | The plan: the finished design document a builder starts from. Each #n cites the numbered decision on the right; only what is not decided carries a mark. |
| Reading a decision | 964×384 | [renders/PlanCitation.png](renders/PlanCitation.png) | [frames/PlanCitation.dc.html](frames/PlanCitation.dc.html) | A citation opened: the decision, its reason, and the way back to Decide. |
| A plan with gaps | 964×350 | [renders/PlanGaps.png](renders/PlanGaps.png) | [frames/PlanGaps.dc.html](frames/PlanGaps.dc.html) | Gaps read as gaps: a Proposed point marked inside the sentence it qualifies, an Open one in the table. |
| After a late change | 964×280 | [renders/PlanUpdated.png](renders/PlanUpdated.png) | [frames/PlanUpdated.dc.html](frames/PlanUpdated.dc.html) | After a late change (D1 reopened), the document is rewritten in place. Only a quiet updated line, with its history kept elsewhere. |
| Ending the session | 608×400 | [renders/PlanEnd.png](renders/PlanEnd.png) | [frames/PlanEnd.dc.html](frames/PlanEnd.dc.html) | Ending: where the result goes. |
| The session converging | 1440×280 | [renders/Convergence.png](renders/Convergence.png) | [frames/Convergence.dc.html](frames/Convergence.dc.html) | The same board at three moments of one session: wide, pruned to one red line, settled. |
