# Graph library research

Three research agents compared libraries for the board's graph on 2026-12-18, from package source, npm and
documentation pages. One of the three opened no web pages. Nothing was run in a browser, so every claim here is from
reading, not from a test. Check versions and licences again before relying on them.

## What the graph has to do

- a few dozen to a few hundred balloons, floating in a force layout, with the dense middle readable as the concept;
- pill-shaped balloons with text, styled in HTML and CSS, two author colours;
- two kinds of link, one of them dashed;
- balloons added and removed live while the owner watches, without the rest of the graph jumping;
- clusters that fold, unfold and can be drilled into;
- hover and key presses on a balloon.

## The choice: d3-force with own HTML elements

d3-force 3.0.1 (ISC licence, about 15 KB) with the balloons as ordinary DOM elements and the links in one SVG layer.
Two of the three agents ranked it first. The owner agreed: "d3 is fine", in plain TypeScript without React.

The deciding finding: **no library gives stable live adding and removing for free.** Every candidate needs the same
recipe that d3-force needs anyway:

- keep one simulation alive for the whole session;
- give a new balloon a starting position near the balloons it links to;
- restart at a low alpha, so the graph settles instead of exploding.

Since the recipe is the same everywhere, the smallest library that leaves the balloons as plain HTML wins.

## What has to be written by hand

- **Pill collision.** d3-force collides circles. Pills need a rectangle-aware collision force, about 40 lines.
- **Cluster folding.** Replacing a cluster's balloons by one balloon and back, keeping positions so that unfolding
  puts things where they were.
- **The cluster outline** that follows its members.

## The others

| Library | Why not |
| --- | --- |
| Cytoscape.js 3.35.1 | capable, but the extensions it would need (fcose, cola, expand-collapse) have had no release in two to four years |
| AntV G6 5.1.1 | has combos for clusters, but is about 1.4 MB |
| xyflow (React Flow) | needs React; its force-layout example is a paid one |
| vis-network 10.1.7 | canvas only, so no HTML balloons, and no enter or exit animation |
| force-graph | cut |
| Sigma 4 | its ForceAtlas2 layout starts over on every edit |
| cosmos.gl | built for very large graphs, not this |
| Cosmograph | CC-BY-NC licence |
| Reagraph | cut |
| tldraw | licence |
