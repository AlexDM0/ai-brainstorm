// The brainstorm board artboard, drawn in forge and Gaia's design system (apps/gaia/page/lib/design-system/styles/tokens.css),
// with authorship in the blueprint project's business (User) and IT (Claude) colours.
import { writeFileSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';

const outputFolder = new URL('./project/', import.meta.url).pathname;
mkdirSync(outputFolder, { recursive: true });
for (const fileName of readdirSync(outputFolder)) if (fileName.endsWith('.dc.html')) unlinkSync(outputFolder + fileName);

// Design-system tokens, light theme.
const token = {
  ground: '#f6f6f6', lane: '#efefef', surface: '#fefefe', ink: '#181818',
  inkMuted: 'rgba(24, 24, 24, 0.72)', inkSubtle: 'rgba(24, 24, 24, 0.68)', inkDisabled: 'rgba(24, 24, 24, 0.45)',
  line: 'rgba(24, 24, 24, 0.11)', lineStrong: 'rgba(24, 24, 24, 0.2)', wash: 'rgba(24, 24, 24, 0.05)',
  signal: '#fa5f01', button: '#f55a00', link: '#c43300', linkTint: '#ffece2', accentEdge: '#ff814c',
  success: '#19a24e', doneFill: '#e3f5e9', doneInk: '#156b37', doneEdge: '#86cf9f',
  errorFill: '#c00910', shadowMenu: '0 12px 32px rgba(0, 0, 0, 0.14)', shadowToast: '0 16px 40px rgba(0, 0, 0, 0.14)',
};
const fontUi = 'Inter, -apple-system, BlinkMacSystemFont, sans-serif';
const fontDisplay = 'Newsreader, Georgia, serif';
const fontMono = 'ui-monospace, SFMono-Regular, Menlo, monospace';

// Authorship: blueprint's cat-business (User) and cat-it (Claude), light theme.
const author = {
  user: { fill: '#BCDCFF', ink: '#153F73', bar: '#7FB4EC', tint: '#F7FBFF' },
  claude: { fill: '#FFC894', ink: '#6E3900', bar: '#EB9A55', tint: '#FFF9F2' },
  folded: { fill: '#efefef', ink: token.ink, bar: token.lineStrong, tint: token.surface },
};
const tensionRed = token.errorFill;

const iconPaths = {
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  chevronLeft: '<path d="m15 18-6-6 6-6"/>',
  pin: '<line x1="12" x2="12" y1="17" y2="22"/><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"/>',
  thumbsUp: '<path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/>',
  swords: '<polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" x2="19" y1="19" y2="13"/><line x1="16" x2="20" y1="16" y2="20"/><line x1="19" x2="21" y1="21" y2="19"/><polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5"/><line x1="5" x2="9" y1="14" y2="18"/><line x1="7" x2="4" y1="17" y2="20"/><line x1="3" x2="5" y1="19" y2="21"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  flip: '<path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/>',
  leadsTo: '<path d="m15 10 5 5-5 5"/><path d="M4 4v7a4 4 0 0 0 4 4h12"/>',
  mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  dashedCircle: '<circle cx="12" cy="12" r="8" stroke-dasharray="3.2 3"/>',
  ring: '<circle cx="12" cy="12" r="7"/>',
  struckRing: '<circle cx="12" cy="12" r="7"/><path d="M6 18 18 6"/>',
  pause: '<line x1="9" x2="9" y1="6" y2="18"/><line x1="15" x2="15" y1="6" y2="18"/>',
  arrowRight: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  arrowUp: '<path d="M12 19V5"/><path d="m6 11 6-6 6 6"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  magnifier: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  pencil: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
  merge: '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 21V9a9 9 0 0 0 9 9"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  split: '<path d="M16 3h5v5"/><path d="M8 3H3v5"/><path d="M12 22v-8.3a4 4 0 0 0-1.17-2.83L3 3"/><path d="m15 9 6-6"/>',
  document: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/>',
  hammer: '<path d="m15 12-8.5 8.5a2.12 2.12 0 1 1-3-3L12 9"/><path d="M17.64 15 22 10.64"/><path d="m20.91 11.7-1.25-1.25c-.6-.6-.93-1.4-.93-2.25v-.86L16.01 4.6a5.56 5.56 0 0 0-3.94-1.64H9l.92.82A6.18 6.18 0 0 1 12 8.4v1.56l2 2h2.47l2.26 1.91"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
};

function icon(name, size = 16, color = 'currentColor', strokeWidth = 2) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" style="flex: none; display: block">${iconPaths[name]}</svg>`;
}

function authorDot(authorName, size = 8) {
  return `<span aria-hidden="true" style="width: ${size}px; height: ${size}px; border-radius: 50%; background: ${author[authorName].bar}; display: block; flex: none"></span>`;
}

// The ping: the design system's form for what waits on User.
const pingDot = `<span aria-hidden="true" style="width: 8px; height: 8px; border-radius: 50%; background: ${token.signal}; box-shadow: 0 0 0 3px rgba(250, 95, 1, 0.18); display: block; flex: none"></span>`;

// Design-system atoms, drawn with their own values.
const buttonBase = `display: inline-flex; align-items: center; justify-content: center; gap: 7px; border-radius: 6px; font: 500 13px/1 ${fontUi}; white-space: nowrap; cursor: pointer`;
const primaryButton = (label, compact = false) => `<button type="button" style="${buttonBase}; height: ${compact ? 30 : 36}px; padding: 0 ${compact ? 11 : 16}px; font-weight: 600; ${compact ? 'font-size: 12.5px;' : ''} color: #ffffff; background: ${token.button}; border: 1px solid ${token.button}">${label}</button>`;
const secondaryButton = (label, options = {}) => `<button type="button" aria-pressed="${options.pressed ? 'true' : 'false'}" style="${buttonBase}; height: ${options.compact ? 30 : 36}px; padding: 0 ${options.compact ? 11 : 16}px; ${options.compact ? 'font-size: 12.5px;' : ''} color: ${token.ink}; background: ${options.pressed ? token.wash : token.surface}; border: 1px solid ${token.lineStrong}; ${options.pressed ? 'font-weight: 600;' : ''}">${options.leading ?? ''}${label}${options.trailing ?? ''}</button>`;
const ghostButton = (label, leading = '') => `<button type="button" style="${buttonBase}; height: 30px; padding: 0 11px; font-size: 12.5px; color: ${token.inkMuted}; background: transparent; border: 1px solid transparent">${leading}${label}</button>`;
const linkButton = (label, leading = '') => `<a href="#" style="display: inline-flex; align-items: center; gap: 6px; font: 500 12.5px/1 ${fontUi}; color: ${token.link}; text-decoration: none; white-space: nowrap">${leading}${label}</a>`;
const iconButton = (name, label) => `<button type="button" aria-label="${label}" style="width: 30px; height: 30px; display: inline-flex; align-items: center; justify-content: center; padding: 0; border-radius: 6px; border: 1px solid ${token.line}; background: transparent; color: ${token.ink}; cursor: pointer">${name === '?' ? `<span style="font: 600 14px/1 ${fontUi}">?</span>` : icon(name, 16)}</button>`;
const tag = (text, options = {}) => `<span style="display: inline-flex; align-items: center; gap: 6px; height: ${options.chip ? 24 : 20}px; padding: 0 8px; border-radius: ${options.chip ? '6px' : '999px'}; font: ${options.bold ? 600 : 500} 11.5px/1 ${fontUi}; color: ${options.color ?? token.inkMuted}; background: ${options.background ?? (options.chip ? token.surface : token.wash)}; border: 1px ${options.dashed ? 'dashed' : 'solid'} ${options.border ?? (options.chip ? token.line : 'transparent')}; white-space: nowrap; ${options.struck ? 'text-decoration: line-through;' : ''}">${options.leading ?? ''}${text}</span>`;
const countText = (value) => `<span style="font: 500 12px/1 ${fontMono}; color: ${token.inkSubtle}; font-variant-numeric: tabular-nums">${value}</span>`;
const keyCap = (label) => `<kbd style="min-width: 18px; height: 18px; box-sizing: border-box; padding: 0 4px; display: inline-flex; align-items: center; justify-content: center; border-radius: 4px; border: 1px solid ${token.lineStrong}; background: ${token.surface}; font: 500 10.5px/1 ${fontMono}; color: ${token.inkMuted}">${label}</kbd>`;
const statePill = (word, options = {}) => `<span style="display: inline-flex; align-items: center; justify-content: center; height: 20px; padding: 0 8px; border-radius: 999px; font: 600 11.5px/1 ${fontUi}; color: ${options.ink ?? token.inkMuted}; background: ${options.tint ?? token.surface}; border: 1px ${options.dashed ? 'dashed' : 'solid'} ${options.edge ?? token.lineStrong}; white-space: nowrap">${word}</span>`;
const pillFor = {
  Proposed: () => statePill('Proposed'),
  Open: () => statePill('Open', { dashed: true }),
  Parked: () => statePill('Parked', { dashed: true }),
};
const card = (style, inner, options = {}) => `<${options.element ?? 'section'} ${options.label ? `aria-label="${options.label}"` : ''} style="position: absolute; ${style}; box-sizing: border-box; background: ${token.surface}; border: 1px solid ${token.lineStrong}; border-radius: 8px; ${options.extra ?? ''}">${inner}</${options.element ?? 'section'}>`;
const popover = (style, inner) => `<div role="dialog" style="position: absolute; ${style}; box-sizing: border-box; padding: 14px 16px; background: ${token.surface}; border: 1px solid ${token.lineStrong}; border-radius: 8px; box-shadow: ${token.shadowMenu}; z-index: 5">${inner}</div>`;
const toast = (style, title, actionLabel) => `<div role="status" style="position: absolute; ${style}; width: 340px; box-sizing: border-box; overflow: hidden; background: ${token.doneFill}; border: 1px solid ${token.doneEdge}; border-radius: 8px; box-shadow: ${token.shadowToast}; z-index: 5">
<div style="display: flex; align-items: center; gap: 12px; padding: 10px 14px"><span style="width: 22px; height: 22px; display: flex; align-items: center; justify-content: center; border-radius: 50%; background: ${token.doneEdge}; color: ${token.doneInk}">${icon('check', 12, 'currentColor', 2.67)}</span><span style="flex: 1; font: 600 13px/19px ${fontUi}">${title}</span>${linkButton(actionLabel, icon('undo', 13))}${keyCap('Z')}</div>
<div style="height: 3px; background: ${token.doneEdge}; width: 55%"></div></div>`;
const calloutClaude = (inner, label = 'Claude') => `<section aria-label="${label}" style="padding: 12px 14px; border-radius: 6px; background: ${author.claude.tint}; border: 1px solid ${author.claude.bar}; display: flex; flex-direction: column; gap: 8px">
<h3 style="margin: 0; display: flex; align-items: center; gap: 8px; font: 600 12.5px/1 ${fontUi}; color: ${author.claude.ink}">${authorDot('claude')}${label}</h3>${inner}</section>`;
const calloutUser = (inner, label) => `<section aria-label="${label}" style="padding: 12px 14px; border-radius: 6px; background: ${author.user.tint}; border: 1px solid ${author.user.bar}; display: flex; flex-direction: column; gap: 8px">
<h3 style="margin: 0; display: flex; align-items: center; gap: 8px; font: 600 12.5px/1 ${fontUi}; color: ${author.user.ink}">${authorDot('user')}${label}</h3>${inner}</section>`;
const bodyText = (text, color = token.ink) => `<p style="margin: 0; font: 400 13.5px/20px ${fontUi}; color: ${color}">${text}</p>`;
const smallText = (text, color = token.inkMuted) => `<span style="font: 400 12px/16px ${fontUi}; color: ${color}">${text}</span>`;

// The graph.
const ideas = {
  runOutcomes: { label: 'Run outcomes', author: 'user', x: 440, y: 230, weight: 2 },
  reuseRate: { label: 'Reuse rate', author: 'claude', x: 660, y: 150, weight: 2 },
  lessonHitRate: { label: 'Lesson hit rate', author: 'claude', x: 610, y: 330, weight: 3, pinned: true },
  timePerStage: { label: 'Time per stage', author: 'user', x: 420, y: 450, weight: 2 },
  reworkLoops: { label: 'Rework loops', author: 'claude', x: 690, y: 480, weight: 2 },
  tokenCost: { label: 'Token cost', author: 'user', x: 150, y: 260, weight: 1 },
  modelPerStage: { label: 'Model per stage', author: 'user', x: 150, y: 345, weight: 1 },
  cacheHits: { label: 'Cache hits', author: 'claude', x: 150, y: 430, weight: 1 },
  review: { label: 'Review', count: 2, author: 'folded', x: 880, y: 320, weight: 1 },
  baselineFirst: { label: 'Baseline first', author: 'claude', x: 250, y: 590, weight: 1 },
  leaderboard: { label: 'Leaderboard', author: 'user', x: 890, y: 90, weight: 1 },
  escalationRate: { label: 'Escalation rate', author: 'claude', x: 880, y: 560, weight: 1 },
  flakyTests: { label: 'Flaky tests', author: 'user', x: 880, y: 560, weight: 1 },
};
const buildsOn = [
  ['runOutcomes', 'reuseRate'], ['runOutcomes', 'lessonHitRate'], ['reuseRate', 'lessonHitRate'],
  ['lessonHitRate', 'timePerStage'], ['lessonHitRate', 'reworkLoops'], ['timePerStage', 'reworkLoops'],
  ['tokenCost', 'runOutcomes'], ['modelPerStage', 'runOutcomes'], ['modelPerStage', 'timePerStage'],
  ['cacheHits', 'timePerStage'], ['review', 'reuseRate'], ['review', 'reworkLoops'],
];
const pullsAgainst = [['baselineFirst', 'timePerStage']];
const fullKeys = ['runOutcomes', 'reuseRate', 'lessonHitRate', 'timePerStage', 'reworkLoops', 'tokenCost', 'modelPerStage', 'cacheHits', 'review', 'baselineFirst', 'leaderboard'];
const prunedKeys = ['runOutcomes', 'reuseRate', 'lessonHitRate', 'timePerStage', 'reworkLoops', 'tokenCost', 'modelPerStage', 'review', 'baselineFirst'];

function balloon(idea, options) {
  const { left, top, mini, state } = options;
  const sizeBoost = mini ? 0 : idea.weight - 1;
  const height = (mini ? 22 : 32) + sizeBoost * 4;
  const fontSize = mini ? 11 : 13 + sizeBoost * 0.5;
  const padding = mini ? 8 : 13 + sizeBoost * 2;
  const palette = author[idea.author];
  let border = `1px solid ${palette.bar}`;
  let background = palette.fill;
  let textColor = palette.ink;
  let shadow = 'none';
  let decoration = 'none';
  if (state === 'proposedCut') { border = `1.5px dashed ${author.claude.bar}`; background = token.surface; textColor = token.inkMuted; }
  if (state === 'proposedCutHovered') { border = `1.5px dashed ${author.claude.bar}`; background = token.surface; textColor = token.ink; shadow = '0 4px 14px rgba(0, 0, 0, 0.14)'; }
  if (state === 'calm') { border = `1px solid ${token.line}`; background = token.surface; textColor = token.inkDisabled; }
  if (state === 'ghost') { border = `1px dashed ${token.lineStrong}`; background = token.surface; textColor = token.inkDisabled; }
  if (state === 'hovered') { border = `1.5px solid ${token.ink}`; shadow = '0 4px 14px rgba(0, 0, 0, 0.14)'; }
  if (state === 'focus') { border = `2px solid ${token.ink}`; }
  if (state === 'cutting') { border = `1.5px dashed ${token.ink}`; background = token.surface; textColor = token.inkMuted; decoration = 'line-through'; }
  if (state === 'affected') { border = `1.5px dashed ${token.ink}`; }
  if (state === 'fresh') { shadow = `0 0 0 4px ${idea.author === 'user' ? 'rgba(127, 180, 236, 0.35)' : 'rgba(235, 154, 85, 0.35)'}`; }
  if (idea.author === 'folded') shadow = `3px 3px 0 -1px ${token.surface}, 3px 3px 0 0 ${token.lineStrong}`;
  const settledMark = state === 'settled' ? icon('check', mini ? 11 : 13, 'currentColor', 2.6) : '';
  const pin = (idea.pinned || state === 'pinned') && !mini ? icon('pin', 13, 'currentColor', 2.2) : '';
  const foldedDots = idea.author === 'folded' ? `<span style="display: flex; gap: 3px">${authorDot('user', 6)}${authorDot('claude', 6)}</span>` : '';
  const label = idea.author === 'folded' ? `${idea.label} · ${idea.count}` : (options.label ?? idea.label);
  const weightValue = (idea.weight > 2 || state === 'pinned') && !mini ? 600 : 500;
  return `<button type="button" data-balloon style="position: absolute; left: ${left}px; top: ${top}px; transform: translate(-50%, -50%); height: ${height}px; padding: 0 ${padding}px; display: flex; align-items: center; gap: 6px; border-radius: 999px; border: ${border}; background: ${background}; box-shadow: ${shadow}; font: ${weightValue} ${fontSize}px/1 ${fontUi}; color: ${textColor}; text-decoration: ${decoration}; white-space: nowrap; cursor: pointer; z-index: 2">${settledMark}${pin}${foldedDots}${label}</button>`;
}

function graphLayer(options) {
  const { keys, scale = 1, scaleY = scale, offsetX = 0, offsetY = 0, mini = false, states = {}, tensions = pullsAgainst,
    extraBuildsOn = [], linkStates = {}, calmLinks = false, positions = {}, labels = {} } = options;
  const visible = new Set(keys);
  const point = (key) => {
    const source = positions[key] ?? ideas[key];
    return [Math.round(source.x * scale + offsetX), Math.round(source.y * scaleY + offsetY)];
  };
  const linkMarkup = [...buildsOn, ...extraBuildsOn].filter(([a, b]) => visible.has(a) && visible.has(b)).map(([a, b]) => {
    const [x1, y1] = point(a); const [x2, y2] = point(b);
    const linkState = linkStates[`${a}-${b}`] ?? linkStates[a] ?? linkStates[b];
    if (linkState === 'affected') return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${token.ink}" stroke-width="1.4" stroke-dasharray="4 4"/>`;
    if (linkState === 'lit') return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${token.ink}" stroke-width="1.8"/>`;
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${calmLinks ? 'rgba(24, 24, 24, 0.12)' : 'rgba(24, 24, 24, 0.28)'}" stroke-width="${mini ? 1 : 1.3}"/>`;
  }).join('');
  const tensionMarkup = tensions.filter(([a, b]) => visible.has(a) && visible.has(b)).map(([a, b]) => {
    const [x1, y1] = point(a); const [x2, y2] = point(b);
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${tensionRed}" stroke-width="${options.strongTension ? 2.2 : 1.6}" stroke-dasharray="6 5"/>`;
  }).join('');
  const balloons = keys.map((key) => {
    const [left, top] = point(key);
    return balloon(ideas[key], { left, top, mini, state: states[key], label: labels[key] });
  }).join('\n');
  return `<svg aria-hidden="true" style="position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible">${linkMarkup}${tensionMarkup}</svg>\n${balloons}`;
}

// Explore geometry: the graph card sits at (24, 72), 1032 by 804.
const exploreOffsetX = 20;
const exploreOffsetY = -22;
const exploreScaleY = 1.15;
const explorePoint = (key) => [ideas[key].x + exploreOffsetX + 24, Math.round(ideas[key].y * exploreScaleY + exploreOffsetY) + 72];

function topBar(activePhase, options = {}) {
  const segments = ['Explore', 'Decide', 'Plan'].map((phase) => {
    const active = phase === activePhase;
    return `<button type="button" aria-pressed="${active}" style="height: 26px; padding: 0 12px; display: inline-flex; align-items: center; gap: 6px; border-radius: 4px; font: ${active ? 600 : 500} 12px/1 ${fontUi}; color: ${active ? token.ink : token.inkMuted}; background: ${active ? token.surface : 'transparent'}; border: 1px solid ${active ? token.signal : 'transparent'}; box-shadow: ${active ? `inset 0 0 0 1px ${token.signal}` : 'none'}; cursor: pointer">${phase}${options.badges?.[phase] ?? ''}</button>`;
  }).join('');
  return `<header style="position: absolute; left: 0; top: 0; width: 1440px; height: 56px; box-sizing: border-box; padding: 0 24px; display: flex; align-items: center; gap: 20px; background: ${token.surface}; border-bottom: 1px solid ${token.line}">
<h1 style="margin: 0; flex: 1; min-width: 0; font: 500 21px/26px ${fontDisplay}; color: ${token.ink}">Which statistics should the system collect to learn from its own runs?</h1>
${options.trailing ?? ''}
<nav aria-label="Phase" style="display: flex; gap: 2px; padding: 2px; border-radius: 6px; background: ${token.wash}">${segments}</nav>
${iconButton('?', 'Keyboard shortcuts')}
</header>`;
}

const rowGrid = 'display: grid; grid-template-columns: 16px minmax(0, 1fr) auto; column-gap: 10px; align-items: center';

function holdingList(title, rows, options = {}) {
  const rowMarkup = rows.map((row) => `<li style="${rowGrid}; min-height: 30px; padding: 0 8px; border-radius: 6px; background: ${row.hovered ? token.wash : 'transparent'}; box-shadow: ${row.fresh ? `inset 0 0 0 1px ${token.lineStrong}` : 'none'}">
<span style="display: flex; justify-content: center">${authorDot(row.author)}</span><span style="font: 400 13px/1.25 ${fontUi}; color: ${token.ink}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">${row.label}</span><span style="display: flex; align-items: center; gap: 6px">${row.trailing ?? ''}</span></li>`).join('');
  const count = options.count ?? rows.length;
  return `<section aria-label="${title}">
<h2 style="${rowGrid}; height: 32px; margin: 0; padding: 0 8px; font: 600 13px/1 ${fontUi}; color: ${token.ink}"><span style="display: flex; justify-content: center; color: ${token.inkMuted}">${icon(options.folded ? 'chevronRight' : 'chevronDown', 14)}</span><span>${title}</span><span style="display: flex; align-items: center; gap: 6px">${options.countMark ?? ''}${countText(count)}</span></h2>
${options.folded ? '' : `<ul style="list-style: none; margin: 0; padding: 0">${rowMarkup}</ul>`}
</section>`;
}

function holdingPanel(style, lists) {
  return card(`${style}; padding: 10px 8px; display: flex; flex-direction: column; gap: 8px`, lists.map(([title, rows, options]) => holdingList(title, rows, options)).join('\n'), { element: 'aside', label: 'Holding lists' });
}

const explorePanelDefault = [
  ['Out of scope', [{ label: 'Per-user cost', author: 'user' }, { label: 'Energy use', author: 'claude' }]],
  ['Parked', [{ label: 'Prompt diffs', author: 'claude' }]],
  ['Settled', [{ label: 'Count every run', author: 'user' }, { label: 'Keep raw logs', author: 'claude' }]],
];

const arrivalPill = (label, extra = '') => `<button type="button" data-balloon style="height: 30px; padding: 0 12px; display: inline-flex; align-items: center; gap: 6px; border-radius: 999px; border: 1px solid ${author.claude.bar}; background: ${author.claude.fill}; font: 500 13px/1 ${fontUi}; color: ${author.claude.ink}; white-space: nowrap; cursor: pointer; ${extra}">${label}</button>`;

function exploreScreen(options = {}) {
  const { keys = fullKeys, states = { reworkLoops: 'hovered', leaderboard: 'proposedCut', cacheHits: 'proposedCut' }, hintFor = 'reworkLoops',
    lists = explorePanelDefault, arrivals = [arrivalPill('Escalation rate'), arrivalPill('Plan drift')], arrivalCount = 2,
    costCluster = 'open', overlay = '', graphOverlay = '', linkStates = {}, tensions = pullsAgainst, empty = false, positions = {}, labels = {} } = options;
  const costBoxTop = Math.round(ideas.tokenCost.y * exploreScaleY + exploreOffsetY - 66);
  const costBoxHeight = Math.round((ideas.cacheHits.y - ideas.tokenCost.y) * exploreScaleY + 66 + 46);
  const hint = hintFor ? (() => {
    const left = ideas[hintFor].x + exploreOffsetX;
    const top = Math.round(ideas[hintFor].y * exploreScaleY + exploreOffsetY + 31);
    return `<div aria-label="Keys" style="position: absolute; left: ${left}px; top: ${top}px; transform: translateX(-50%); display: flex; gap: 4px; z-index: 3">${keyCap('O')}${keyCap('P')}${keyCap('S')}</div>`;
  })() : '';
  const graphInner = empty
    ? `<p style="position: absolute; left: 0; right: 0; top: 330px; margin: 0; text-align: center; font: 400 13.5px/20px ${fontUi}; color: ${token.inkSubtle}">Ideas land here as they are said.</p>`
    : `${costCluster === 'open' ? `<div aria-label="Cost cluster" style="position: absolute; left: ${50 + exploreOffsetX}px; top: ${costBoxTop}px; width: 200px; height: ${costBoxHeight}px; box-sizing: border-box; border: 1px dashed ${token.lineStrong}; border-radius: 8px; background: ${token.ground}">
<span style="position: absolute; left: 12px; top: 10px; display: flex; align-items: center; gap: 4px; font: 600 12px/1 ${fontUi}; color: ${token.inkMuted}">${icon('chevronDown', 12)}Cost</span></div>` : ''}
${graphLayer({ keys, offsetX: exploreOffsetX, offsetY: exploreOffsetY, scaleY: exploreScaleY, states, linkStates, tensions, positions, labels })}
${hint}${graphOverlay}`;
  const arrivalStrip = empty || arrivals === null ? '' : `<section aria-label="Arrived" style="position: absolute; left: 0; bottom: 0; width: 100%; height: 60px; box-sizing: border-box; padding: 0 20px; display: flex; align-items: center; gap: 10px; border-top: 1px solid ${token.line}; background: ${token.ground}; border-radius: 0 0 8px 8px">
<h2 style="margin: 0 8px 0 0; display: flex; align-items: center; gap: 8px; font: 600 13px/1 ${fontUi}">Arrived${countText(arrivalCount)}</h2>${arrivals.join('')}</section>`;
  return `${topBar('Explore', options.topBarOptions)}
${card('left: 24px; top: 72px; width: 1032px; height: 804px; overflow: hidden', `<div style="position: absolute; inset: 0">${graphInner}</div>${arrivalStrip}`, { element: 'main', label: 'Idea graph' })}
${holdingPanel('left: 1080px; top: 72px; width: 336px', empty ? [['Out of scope', []], ['Parked', []], ['Settled', []]] : lists)}
${overlay}`;
}

// Decide components.
const decideMiniScale = 0.38;
const decideMiniWidth = 400;
const decideMiniHeight = 260;
const decideMiniOffsetX = Math.round((decideMiniWidth - 730 * decideMiniScale) / 2 - 150 * decideMiniScale) + 4;
const decideMiniOffsetY = Math.round((decideMiniHeight - 440 * decideMiniScale) / 2 - 150 * decideMiniScale);

const sectionLabelGrid = 'display: grid; grid-template-columns: 16px minmax(0, 1fr) auto; column-gap: 10px; align-items: center';
function foldSection(label, content, options = {}) {
  const { folded = false, summary = '', labelColor = token.ink, dot = '', trailing = '' } = options;
  const header = `<h3 style="margin: 0; ${sectionLabelGrid}; min-height: 22px; font: 600 13px/1.3 ${fontUi}; color: ${labelColor}"><span style="color: ${token.inkMuted}">${icon(folded ? 'chevronRight' : 'chevronDown', 14)}</span><span style="display: flex; align-items: center; gap: 8px; min-width: 0">${dot}${label}${folded && summary ? `<span style="font-weight: 400; color: ${token.inkMuted}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">${summary}</span>` : ''}</span><span>${trailing}</span></h3>`;
  if (folded) return `<section style="padding: 2px 0">${header}</section>`;
  return `<section style="display: flex; flex-direction: column; gap: 10px">${header}<div style="padding-left: 26px">${content}</div></section>`;
}
const decisionChip = (id, text) => `<a href="#" style="display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 8px; border-radius: 6px; border: 1px solid ${token.line}; background: ${token.surface}; font: 500 12px/1 ${fontUi}; color: ${token.ink}; text-decoration: none; white-space: nowrap"><span style="font: 600 11.5px/1 ${fontMono}">${id}</span><span style="color: ${token.inkMuted}">${text}</span></a>`;
const ideaChip = (label, authorName) => `<a href="#" style="display: inline-flex; align-items: center; height: 24px; padding: 0 10px; border-radius: 999px; border: 1px solid ${author[authorName].bar}; background: ${author[authorName].fill}; font: 500 12px/1 ${fontUi}; color: ${author[authorName].ink}; text-decoration: none; white-space: nowrap">${label}</a>`;
const chipRow = (chips) => `<div style="display: flex; flex-wrap: wrap; gap: 6px">${chips.join('')}</div>`;
function relations(buildsOnChips, dependsChips) {
  const column = (label, chips) => `<div style="display: flex; flex-direction: column; gap: 8px; min-width: 0"><h3 style="margin: 0; font: 600 13px/1.3 ${fontUi}">${label}</h3>${chipRow(chips)}</div>`;
  return `<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 20px; padding-left: 26px">${column('Builds on', buildsOnChips)}${column('Depends on it', dependsChips)}</div>`;
}
const spinner = `<span aria-hidden="true" style="width: 12px; height: 12px; box-sizing: border-box; border: 1.5px solid ${token.inkMuted}; border-left-color: transparent; border-radius: 50%; display: block"></span>`;
function facts(rows) {
  const iconFor = (row) => row.checking ? `<span style="padding-top: 3px; display: flex; width: 16px; justify-content: center">${spinner}</span>` : `<span style="padding-top: 2px; color: ${row.unverified ? token.inkMuted : token.ink}">${icon(row.unverified ? 'dashedCircle' : 'checkCircle', 16)}</span>`;
  return `<ul style="list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px">${rows.map((row) => `<li style="display: grid; grid-template-columns: 16px minmax(0, 1fr); column-gap: 10px; align-items: start; ${row.highlight ? `margin: -6px -8px; padding: 6px 8px; border-radius: 6px; background: ${token.wash};` : ''}">${iconFor(row)}<span style="display: flex; flex-direction: column; gap: 2px"><span style="font: 400 13.5px/20px ${fontUi}; color: ${row.checking ? token.inkMuted : token.ink}">${row.text}</span>${smallText(`${row.unverified ? '<b style="font-weight: 600">Unverified</b> · ' : ''}${row.checking ? '<b style="font-weight: 600">Checking</b> · ' : ''}${row.source}`)}</span></li>`).join('')}</ul>`;
}
const argumentRow = (iconName, text, color = token.ink) => `<div style="display: grid; grid-template-columns: 16px minmax(0, 1fr); column-gap: 10px; align-items: start"><span style="padding-top: 2px; color: ${token.inkMuted}">${icon(iconName, 16)}</span><span style="font: 400 13px/19px ${fontUi}; color: ${color}">${text}</span></div>`;
function optionCard(letter, name, forText, againstText, leadsTo, options = {}) {
  const palette = options.authorName ? author[options.authorName] : null;
  return `<div style="padding: 14px 16px; border-radius: 8px; border: ${options.selected ? `1px solid ${token.signal}` : `1px solid ${palette ? palette.bar : token.lineStrong}`}; box-shadow: ${options.selected ? `inset 0 0 0 1px ${token.signal}` : 'none'}; background: ${palette ? palette.tint : token.surface}; display: flex; flex-direction: column; gap: 10px; min-width: 0">
<h4 style="margin: 0; display: grid; grid-template-columns: 16px minmax(0, 1fr) auto; column-gap: 10px; align-items: center; font: 600 14px/1.3 ${fontUi}"><span style="font: 700 13px/1 ${fontMono}; color: ${token.inkMuted}">${letter}</span><span>${name}</span><span>${options.mark ?? ''}</span></h4>
${argumentRow('thumbsUp', forText)}
${argumentRow('swords', againstText)}
<div style="border-top: 1px solid ${token.line}; padding-top: 10px">${argumentRow('leadsTo', `<b style="font-weight: 600; color: ${token.ink}">Leads to</b> ${leadsTo}`, token.inkMuted)}</div>
${options.footer ?? ''}
</div>`;
}
const foldedOption = (letter, name, summary) => `<div style="display: grid; grid-template-columns: 16px minmax(0, 1fr) 14px; column-gap: 10px; align-items: center; padding: 9px 16px; border-radius: 8px; border: 1px solid ${token.lineStrong}"><span style="font: 700 13px/1 ${fontMono}; color: ${token.inkMuted}">${letter}</span><span style="font: 600 13.5px/1.3 ${fontUi}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">${name} <span style="font-weight: 400; color: ${token.inkMuted}">${summary}</span></span><span style="color: ${token.inkMuted}">${icon('chevronRight', 14)}</span></div>`;

function answerArea({ optionLabels = ['A', 'B'], ownAnswer = '' } = {}) {
  const buttons = optionLabels.map((label) => `<span style="flex: none">${secondaryButton(label)}</span>`).join('');
  const text = ownAnswer
    ? `<span style="font: 400 13.5px/20px ${fontUi}; color: ${token.ink}">${ownAnswer}</span>`
    : `<span style="font: 400 13.5px/20px ${fontUi}; color: ${token.inkSubtle}">Type your own answer</span>`;
  return `<section aria-label="Answer" style="display: flex; flex-direction: column; gap: 10px">
<h3 style="margin: 0; font: 600 13px/1.3 ${fontUi}">Answer</h3>
<div style="display: flex; gap: 8px; align-items: flex-start">${buttons}
<label style="flex: 1; min-width: 0; min-height: 36px; box-sizing: border-box; display: grid; grid-template-columns: auto minmax(0, 1fr) 26px; column-gap: 10px; align-items: start; padding: 7px 5px 7px 12px; border-radius: 6px; border: 1px solid ${ownAnswer ? author.user.bar : token.lineStrong}; box-shadow: ${ownAnswer ? `inset 0 0 0 1px ${author.user.bar}` : 'none'}; background: ${token.surface}">
<span style="font: 500 13px/20px ${fontUi}; color: ${token.ink}">Other</span>${text}
<span style="width: 26px; height: 22px; border-radius: 4px; display: flex; align-items: center; justify-content: center; background: ${ownAnswer ? token.button : token.wash}; color: ${ownAnswer ? '#ffffff' : token.inkDisabled}">${icon('send', 13)}</span>
</label></div>
</section>`;
}

const stateMarks = {
  decided: `<span style="color: ${token.success}">${icon('check', 16, 'currentColor', 2.6)}</span>`,
  focus: `<span style="width: 16px; height: 16px; display: flex; align-items: center; justify-content: center">${pingDot}</span>`,
  open: `<span style="color: ${token.inkMuted}">${icon('dashedCircle', 16)}</span>`,
  proposed: `<span style="color: ${token.ink}">${icon('ring', 16)}</span>`,
  dropped: `<span style="color: ${token.inkDisabled}">${icon('struckRing', 16)}</span>`,
  parked: `<span style="color: ${token.inkMuted}">${icon('pause', 16, 'currentColor', 2.4)}</span>`,
  checking: `<span style="width: 16px; height: 16px; display: flex; align-items: center; justify-content: center">${spinner}</span>`,
  reopened: `<span style="width: 16px; height: 16px; display: flex; align-items: center; justify-content: center">${pingDot}</span>`,
};

function decisionNav(rows, progress, options = {}) {
  const items = rows.map((row) => {
    const textColor = ['decided', 'dropped', 'parked'].includes(row.state) ? token.inkMuted : token.ink;
    const decoration = row.state === 'dropped' ? 'line-through' : 'none';
    return `<li style="display: grid; grid-template-columns: 16px 26px minmax(0, 1fr); column-gap: 8px; align-items: start; padding: 9px 10px; border-radius: 6px; background: ${['focus', 'reopened'].includes(row.state) ? token.wash : 'transparent'}; box-shadow: ${row.fresh ? `inset 0 0 0 1px ${token.lineStrong}` : 'none'}">
<span style="padding-top: 1px">${stateMarks[row.state]}</span><span style="font: 600 12px/18px ${fontMono}; color: ${textColor}">${row.id}</span><span style="display: flex; flex-direction: column; align-items: flex-start; gap: 3px"><span style="font: ${['focus', 'reopened'].includes(row.state) ? 600 : 400} 13px/18px ${fontUi}; color: ${textColor}; text-decoration: ${decoration}">${row.text}</span>${row.note ? smallText(row.note) : ''}${row.tag ? `<span style="margin-top: 2px">${tag(row.tag)}</span>` : ''}${row.pill ? `<span style="margin-top: 2px">${row.pill}</span>` : ''}</span></li>`;
  }).join('');
  return card(`left: ${options.left ?? 24}px; top: ${options.top ?? 72}px; width: ${options.width ?? 240}px; padding: 10px 6px`, `<h2 style="margin: 0 0 4px; padding: 0 10px; height: 32px; display: flex; align-items: center; justify-content: space-between; font: 600 13px/1 ${fontUi}">Decisions${countText(progress)}</h2>
<ol style="list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px">${items}</ol>${options.footer ?? ''}`, { element: 'nav', label: 'Decisions' });
}

function decideMiniGraph(options) {
  const { states, tensions = [], tagLabel, tagBetween, tagNudge = [0, 0], extraBuildsOn = [], keys = prunedKeys, extraKeys = [], top = 72, extraOverlay = '' } = options;
  let tagMarkup = '';
  if (tagLabel) {
    const [fromKey, toKey] = tagBetween;
    const tagX = Math.round(((ideas[fromKey].x + ideas[toKey].x) / 2) * decideMiniScale + decideMiniOffsetX) + tagNudge[0];
    const tagY = Math.round(((ideas[fromKey].y + ideas[toKey].y) / 2) * decideMiniScale + decideMiniOffsetY) + tagNudge[1];
    tagMarkup = `<span style="position: absolute; left: ${tagX}px; top: ${tagY}px; transform: translate(-50%, -50%); padding: 3px 6px; border-radius: 4px; background: ${token.ink}; color: #ffffff; font: 600 10.5px/1 ${fontMono}; z-index: 3">${tagLabel}</span>`;
  }
  return card(`left: 1016px; top: ${top}px; width: ${decideMiniWidth}px; height: ${decideMiniHeight}px; overflow: hidden`, `<div style="position: absolute; inset: 0">${graphLayer({ keys: [...keys, ...extraKeys], scale: decideMiniScale, offsetX: decideMiniOffsetX, offsetY: decideMiniOffsetY, mini: true, strongTension: true, calmLinks: true, tensions, states, extraBuildsOn, positions: options.positions })}${tagMarkup}${extraOverlay}</div>`, { element: 'figure', label: 'Board', extra: 'margin: 0' });
}
function foldedHoldingPanel(top, lists) {
  return holdingPanel(`left: 1016px; top: ${top}px; width: ${decideMiniWidth}px`, lists.map(([title, count]) => [title, [], { folded: true, count }]));
}
function decisionCard(headerMarkup, sections, options = {}) {
  return card(`left: 280px; top: 72px; width: 720px; padding: 26px 30px 30px; display: flex; flex-direction: column; gap: 18px`, `${headerMarkup}\n${sections.join('\n')}`, { element: 'main', label: 'Decision in focus' });
}
const decisionHeader = (id, title, extra = '') => `<div style="display: flex; flex-direction: column; gap: 8px">
<span style="display: flex; align-items: center; gap: 8px; font: 600 12px/1 ${fontMono}; color: ${token.inkMuted}">${id}${extra}</span>
<h2 style="margin: 0; font: 500 22px/28px ${fontDisplay}">${title}</h2>
</div>`;

function decideScreen({ rows, progress, header, sections, graph, holding = [['Out of scope', 4], ['Parked', 2], ['Settled', 4]], overlay = '', navFooter = '' }) {
  return `${topBar('Decide')}
${decisionNav(rows, progress, { footer: navFooter })}
${decisionCard(header, sections)}
${decideMiniGraph(graph)}
${foldedHoldingPanel(72 + decideMiniHeight + 16, holding)}
${overlay}`;
}

function artboard({ title, width = 1440, height, body }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&amp;family=Newsreader:opsz,wght@6..72,500&amp;display=swap" rel="stylesheet">
<style>
body{margin:0}
a{color:#c43300}a:hover{color:#181818}
</style>
</helmet>
<div style="position: relative; width: ${width}px; height: ${height}px; overflow: hidden; background: ${token.ground}; font-family: ${fontUi}; color: ${token.ink}">
${body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":${width},"height":${height}}}'>
class Component extends DCLogic {
renderVals() {
return {};
}
}
</script>
</body>
</html>
`;
}

// A close-up: the same screen, cropped to a region at 1:1.
const crop = (screenBody, x, y, screenHeight = 900) => `<div style="position: absolute; left: ${-x}px; top: ${-y}px; width: 1440px; height: ${screenHeight}px">${screenBody}</div>`;

const frames = [];
function addFrame(row, fileName, title, width, height, body, caption) {
  writeFileSync(outputFolder + fileName, artboard({ title, width, height, body }));
  frames.push({ row, fileName, title, width, height, caption });
}

// ============ Explore row ============
addFrame('explore', 'ExploreEmpty.dc.html', 'Empty start', 1440, 900, exploreScreen({ empty: true }),
  'Empty start: the topic, an empty board and empty holding lists.');

addFrame('explore', 'Main.dc.html', 'Explore', 1440, 900, exploreScreen(),
  'Explore. Blue = the user’s idea, orange = Claude’s, red dashed = pulls against. Bigger = more ideas build on it. Pin = marked central by hand. Orange dashes = Claude proposes to cut. Rework loops is hovered, with its keys.');

// Arrivals: one pulled in, one dismissed.
{
  const [escalationLeft, escalationTop] = [ideas.escalationRate.x, ideas.escalationRate.y];
  const screen = exploreScreen({
    keys: [...fullKeys, 'escalationRate'], states: { escalationRate: 'fresh', leaderboard: 'proposedCut', cacheHits: 'proposedCut' }, hintFor: null,
    arrivals: [`<span style="display: inline-flex; align-items: center; gap: 8px">${arrivalPill('Plan drift', 'opacity: 0.55; text-decoration: line-through')}${tag('To out of scope', { leading: icon('arrowRight', 12) })}</span>`],
    arrivalCount: 0,
    graphOverlay: `<span style="position: absolute; left: ${escalationLeft + exploreOffsetX}px; top: ${Math.round(escalationTop * exploreScaleY + exploreOffsetY) + 26}px; transform: translateX(-50%); color: ${token.inkMuted}; display: flex; align-items: center; gap: 4px; font: 500 11.5px/1 ${fontUi}; z-index: 3">${icon('arrowUp', 12)}Pulled in</span>`,
    lists: [['Out of scope', [{ label: 'Per-user cost', author: 'user' }, { label: 'Energy use', author: 'claude' }, { label: 'Plan drift', author: 'claude', fresh: true }]], explorePanelDefault[1], explorePanelDefault[2]],
    overlay: toast('left: 1080px; top: 796px', 'Plan drift is out of scope', 'Undo'),
  });
  addFrame('explore', 'ExploreArrivals.dc.html', 'Arriving ideas', 1440, 420, crop(screen, 0, 480),
    'Arriving ideas: Escalation rate pulled into the board (Enter), Plan drift sent to out of scope (O), with undo.');
}

// Acting on a hovered balloon: four results.
{
  const panelWidth = 336;
  const result = (keyLabel, actionWord, listTitle, listRows, balloonState, toastText) => {
    const ghostOrBalloon = balloonState === 'pinned'
      ? balloon({ ...ideas.reworkLoops, pinned: true }, { left: 168, top: 35, state: 'pinned' })
      : balloon(ideas.reworkLoops, { left: 168, top: 35, state: 'ghost' });
    const listMarkup = listTitle
      ? `<div style="position: absolute; left: 0; top: 124px; width: ${panelWidth}px">${card('left: 0; top: 0; width: 100%; padding: 8px', holdingList(listTitle, listRows, { countMark: `<span style="color: ${token.success}">${icon('arrowUp', 12, 'currentColor', 2.4)}</span>` }), { element: 'div' })}</div>`
      : '';
    return `<figure style="position: relative; margin: 0; width: ${panelWidth}px; height: 370px">
<div style="position: absolute; left: 0; top: 0; display: flex; align-items: center; gap: 8px">${keyCap(keyLabel)}<span style="font: 600 13px/1 ${fontUi}">${actionWord}</span></div>
<div style="position: absolute; left: 0; top: 30px; width: ${panelWidth}px; height: 70px; border-radius: 8px; background: ${token.surface}; border: 1px solid ${token.lineStrong}"><div style="position: relative; width: 100%; height: 100%">${ghostOrBalloon}</div></div>
${listMarkup}
${toastText ? toast(`left: 0; top: ${listTitle ? 310 : 124}px; width: ${panelWidth}px`, toastText, 'Undo') : ''}
</figure>`;
  };
  const body = `<div style="position: absolute; left: 24px; top: 24px; display: grid; grid-template-columns: repeat(4, ${panelWidth}px); column-gap: 32px">
${result('O', 'Out of scope', 'Out of scope', [{ label: 'Per-user cost', author: 'user' }, { label: 'Energy use', author: 'claude' }, { label: 'Rework loops', author: 'claude', fresh: true }], 'ghost', 'Rework loops is out of scope')}
${result('P', 'Parked', 'Parked', [{ label: 'Prompt diffs', author: 'claude' }, { label: 'Rework loops', author: 'claude', fresh: true }], 'ghost', 'Rework loops is parked')}
${result('S', 'Settled', 'Settled', [{ label: 'Count every run', author: 'user' }, { label: 'Keep raw logs', author: 'claude' }, { label: 'Rework loops', author: 'claude', fresh: true }], 'ghost', 'Rework loops is settled')}
${result('C', 'Pinned as central', null, [], 'pinned', 'Rework loops is pinned as central')}
</div>`;
  addFrame('explore', 'ExploreKeys.dc.html', 'Acting on a balloon', 1488, 412, body,
    'One balloon, four keys: it leaves a dashed place behind, its row lands in the list with the count up, and a toast offers undo for a few seconds. Pinning keeps it on the board, drawn larger.');
}

// Cutting a balloon others depend on.
{
  const [timeLeft, timeTop] = explorePoint('timePerStage');
  const notice = popover(`left: ${timeLeft - 24 - 78}px; top: ${timeTop - 72 + 62}px; width: 410px`, `<div style="display: flex; flex-direction: column; gap: 12px">
<p style="margin: 0; font: 600 13px/19px ${fontUi}">Time per stage out of scope?</p>
<p style="margin: 0; font: 400 12.5px/18px ${fontUi}; color: ${token.inkMuted}">4 ideas build on this: Lesson hit rate, Rework loops, Model per stage, Cache hits.</p>
${calloutClaude(bodyText('Rework loops and the baseline need stage times to compare anything.'))}
<div style="display: flex; gap: 8px">${secondaryButton('Keep', { compact: true })}${secondaryButton('Cut anyway', { compact: true })}</div>
</div>`);
  const screen = exploreScreen({
    states: { timePerStage: 'cutting', lessonHitRate: 'affected', reworkLoops: 'affected', modelPerStage: 'affected', cacheHits: 'affected', leaderboard: 'proposedCut' },
    hintFor: null, linkStates: { timePerStage: 'affected' }, arrivals: null,
    overlay: '',
    graphOverlay: notice,
  });
  addFrame('explore', 'ExploreCutDependents.dc.html', 'Cutting what others build on', 1056, 830, crop(screen, 0, 56),
    'Cutting a balloon others build on: what hangs from it is dashed, the notice names it, and Claude objects in its own colour.');
}

// Claude proposes a cut: hovered, with accept and refuse.
{
  const [boardLeft, boardTop] = explorePoint('leaderboard');
  const screen = exploreScreen({
    states: { leaderboard: 'proposedCutHovered', cacheHits: 'proposedCut' }, hintFor: null,
    overlay: popover(`left: ${boardLeft - 164}px; top: ${boardTop + 26}px; width: 280px`, `<div style="display: flex; flex-direction: column; gap: 10px">
<p style="margin: 0; display: flex; align-items: center; gap: 8px; font: 600 12.5px/1 ${fontUi}; color: ${author.claude.ink}">${authorDot('claude')}Claude proposes cutting this</p>
${bodyText('A ranking compares people; the statistics judge stages.')}
<div style="display: flex; gap: 8px; align-items: center">${secondaryButton('Cut', { compact: true, trailing: keyCap('X') })}${secondaryButton('Keep', { compact: true, trailing: keyCap('K') })}</div></div>`),
  });
  addFrame('explore', 'ExploreClaudeCut.dc.html', 'Claude proposes a cut', 440, 290, crop(screen, 640, 110),
    'A cut Claude proposes, hovered: its reason and keep or cut.');
}

// Restoring from a holding list.
{
  const [timeLeft, timeTop] = explorePoint('timePerStage');
  const [cacheLeft, cacheTop] = explorePoint('cacheHits');
  const screen = exploreScreen({
    states: { cacheHits: 'ghost', timePerStage: 'focus', leaderboard: 'proposedCut' }, hintFor: null,
    linkStates: { 'cacheHits-timePerStage': 'affected' },
    lists: [['Out of scope', [{ label: 'Per-user cost', author: 'user' }, { label: 'Energy use', author: 'claude' }, { label: 'Cache hits', author: 'claude', hovered: true, trailing: `${linkButton('Restore', icon('undo', 13))}${keyCap('R')}` }]], explorePanelDefault[1], explorePanelDefault[2]],
  });
  addFrame('explore', 'ExploreRestore.dc.html', 'Restoring from a list', 1440, 560, crop(screen, 0, 56),
    'Restoring: hovering a row shows where it sat and what it touched; R puts it back.');
}

// Clusters: folded, open, drilled in.
{
  const panel = (title, inner) => `<figure style="position: relative; margin: 0; width: 440px; height: 340px; box-sizing: border-box; background: ${token.surface}; border: 1px solid ${token.lineStrong}; border-radius: 8px; overflow: hidden">${inner}<figcaption style="position: absolute; left: 14px; bottom: 12px; font: 500 12px/1 ${fontUi}; color: ${token.inkMuted}">${title}</figcaption></figure>`;
  const stub = (x, y, label) => `<span style="position: absolute; left: ${x}px; top: ${y}px; transform: translateY(-50%); font: 500 12px/1 ${fontUi}; color: ${token.inkSubtle}; white-space: nowrap">${label}</span>`;
  const line = (x1, y1, x2, y2, dashed = false) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="rgba(24, 24, 24, 0.28)" stroke-width="1.3" ${dashed ? 'stroke-dasharray="4 4"' : ''}/>`;
  const folded = `<svg aria-hidden="true" style="position: absolute; inset: 0; width: 100%; height: 100%">${line(150, 150, 330, 100)}${line(150, 150, 330, 220)}</svg>
${balloon({ label: 'Cost', count: 3, author: 'folded', weight: 1 }, { left: 150, top: 150 })}${stub(336, 100, 'Run outcomes')}${stub(336, 220, 'Time per stage')}
<div style="position: absolute; left: 150px; top: 182px; transform: translateX(-50%); display: flex; gap: 4px">${keyCap('F')}</div>`;
  const open = `<div style="position: absolute; left: 40px; top: 40px; width: 200px; height: 236px; box-sizing: border-box; border: 1px dashed ${token.lineStrong}; border-radius: 8px; background: ${token.ground}"><span style="position: absolute; left: 12px; top: 10px; display: flex; align-items: center; gap: 4px; font: 600 12px/1 ${fontUi}; color: ${token.inkMuted}">${icon('chevronDown', 12)}Cost</span></div>
<svg aria-hidden="true" style="position: absolute; inset: 0; width: 100%; height: 100%">${line(140, 96, 330, 100)}${line(140, 166, 330, 100)}${line(140, 166, 330, 220)}${line(140, 236, 330, 220)}</svg>
${balloon(ideas.tokenCost, { left: 140, top: 96 })}${balloon(ideas.modelPerStage, { left: 140, top: 166 })}${balloon(ideas.cacheHits, { left: 140, top: 236 })}${stub(336, 100, 'Run outcomes')}${stub(336, 220, 'Time per stage')}`;
  const drilled = `<div style="position: absolute; left: 0; top: 0; right: 0; height: 40px; display: flex; align-items: center; gap: 6px; padding: 0 10px; border-bottom: 1px solid ${token.line}">${ghostButton('All ideas', icon('chevronLeft', 14))}<span style="color: ${token.inkSubtle}">/</span><span style="font: 600 13px/1 ${fontUi}">Cost</span><span style="margin-left: auto">${keyCap('Esc')}</span></div>
<svg aria-hidden="true" style="position: absolute; inset: 0; width: 100%; height: 100%">${line(140, 110, 260, 190)}${line(140, 190, 260, 190)}${line(140, 270, 260, 190)}${line(260, 190, 330, 120, true)}${line(260, 190, 330, 260, true)}</svg>
${balloon({ ...ideas.tokenCost, weight: 2 }, { left: 140, top: 110 })}${balloon({ ...ideas.modelPerStage, weight: 2 }, { left: 140, top: 190 })}${balloon({ ...ideas.cacheHits, weight: 2 }, { left: 140, top: 270 })}
<span style="position: absolute; left: 260px; top: 190px; width: 8px; height: 8px; transform: translate(-50%, -50%); border-radius: 50%; background: rgba(24, 24, 24, 0.28)"></span>
${stub(336, 120, 'Run outcomes')}${stub(336, 260, 'Time per stage')}`;
  const body = `<div style="position: absolute; left: 24px; top: 24px; display: grid; grid-template-columns: repeat(3, 440px); column-gap: 24px">${panel('Folded', folded)}${panel('Open', open)}${panel('Drilled in', drilled)}</div>`;
  addFrame('explore', 'ExploreClusters.dc.html', 'Clusters', 1416, 388, body,
    'A cluster folded into one balloon (F), open with its outline, and drilled into: it fills the board, outside ideas fade to names, Esc goes back.');
}

// Finding a balloon by typing.
{
  const [lessonLeft] = explorePoint('lessonHitRate');
  const calmAll = Object.fromEntries(fullKeys.map((key) => [key, key === 'lessonHitRate' ? 'focus' : 'calm']));
  const screen = exploreScreen({
    states: calmAll, hintFor: null, linkStates: {},
    graphOverlay: `<div role="search" style="position: absolute; left: ${lessonLeft - 24 - 150}px; top: 16px; width: 300px; height: 36px; box-sizing: border-box; padding: 0 10px; display: flex; align-items: center; gap: 8px; background: ${token.surface}; border: 1px solid ${token.signal}; box-shadow: inset 0 0 0 1px ${token.signal}; border-radius: 6px; z-index: 4"><span style="color: ${token.inkMuted}">${icon('magnifier', 15)}</span><span style="flex: 1; font: 400 13.5px/1 ${fontUi}">les<span style="display: inline-block; width: 1px; height: 15px; background: ${token.ink}; vertical-align: -2px"></span></span>${countText('1 of 1')}</div>`,
  });
  addFrame('explore', 'ExploreFind.dc.html', 'Finding by typing', 720, 520, crop(screen, 300, 56),
    'Typing jumps: a few letters, the match focused, the rest quiet. Enter keeps the focus, Esc clears.');
}

// Correcting a balloon: a misheard label and a duplicate. Added use case.
{
  const panel = (title, inner) => `<figure style="position: relative; margin: 0; width: 440px; height: 220px; box-sizing: border-box; background: ${token.surface}; border: 1px solid ${token.lineStrong}; border-radius: 8px">${inner}<figcaption style="position: absolute; left: 14px; bottom: 12px; font: 500 12px/1 ${fontUi}; color: ${token.inkMuted}">${title}</figcaption></figure>`;
  const rename = `<div style="position: absolute; left: 50%; top: 70px; transform: translate(-50%, -50%); height: 36px; padding: 0 6px 0 14px; display: flex; align-items: center; gap: 8px; border-radius: 999px; border: 2px solid ${token.ink}; background: ${author.claude.fill}; font: 600 13.5px/1 ${fontUi}; color: ${author.claude.ink}">Lesson hit rate<span style="display: inline-block; width: 1px; height: 15px; background: ${token.ink}"></span>${keyCap('Enter')}</div>
<p style="position: absolute; left: 0; right: 0; top: 104px; margin: 0; text-align: center; font: 400 12px/16px ${fontUi}; color: ${token.inkSubtle}">Was: <span style="text-decoration: line-through">Listen hit rate</span></p>
<div style="position: absolute; left: 50%; top: 134px; transform: translateX(-50%); display: flex; gap: 4px">${keyCap('E')}<span style="font: 400 12px/18px ${fontUi}; color: ${token.inkSubtle}">rename</span></div>`;
  const merge = `<svg aria-hidden="true" style="position: absolute; inset: 0; width: 100%; height: 100%"><path d="M150 70 C 200 70, 210 110, 220 110 M290 70 C 240 70, 230 110, 220 110" stroke="${token.ink}" stroke-width="1.4" fill="none" stroke-dasharray="4 4"/></svg>
${balloon(ideas.runOutcomes, { left: 120, top: 56, state: 'focus' })}${balloon({ label: 'Outcome per run', author: 'claude', weight: 1 }, { left: 320, top: 56, state: 'focus' })}
<div style="position: absolute; left: 50%; top: 120px; transform: translateX(-50%); display: flex; gap: 8px; align-items: center">${secondaryButton('Merge into Run outcomes', { compact: true, leading: icon('merge', 14), trailing: keyCap('M') })}</div>`;
  const body = `<div style="position: absolute; left: 24px; top: 24px; display: grid; grid-template-columns: repeat(2, 440px); column-gap: 24px">${panel('A misheard label, renamed', rename)}${panel('Two balloons that mean the same, merged', merge)}</div>`;
  addFrame('explore', 'ExploreCorrect.dc.html', 'Correcting a balloon', 952, 268, body,
    'Added: dictation mishears, and ideas repeat. Rename in place (E); select two and merge (M), keeping both authors’ links.');
}

// Keyboard help.
{
  const keyRow = (keyLabel, word) => `<li style="display: grid; grid-template-columns: 60px minmax(0, 1fr); column-gap: 10px; align-items: center; min-height: 26px"><span style="display: flex; gap: 4px">${keyLabel.split(' ').map(keyCap).join('')}</span><span style="font: 400 13px/1.3 ${fontUi}">${word}</span></li>`;
  const group = (title, rows) => `<section style="display: flex; flex-direction: column; gap: 4px"><h3 style="margin: 0; font: 600 12px/16px ${fontUi}; color: ${token.inkMuted}">${title}</h3><ul style="list-style: none; margin: 0; padding: 0">${rows.map(([keyLabel, word]) => keyRow(keyLabel, word)).join('')}</ul></section>`;
  const panelMarkup = popover('right: 24px; top: 64px; width: 520px; padding: 18px 20px', `<div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px"><h2 style="margin: 0; font: 500 21px/26px ${fontDisplay}">Keys</h2>${iconButton('close', 'Close')}</div>
<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 24px; row-gap: 16px">
${group('On a balloon', [['O', 'Out of scope'], ['P', 'Park'], ['S', 'Settle'], ['C', 'Pin as central'], ['E', 'Rename'], ['M', 'Merge the selected']])}
${group('Claude’s proposals', [['Enter', 'Pull an arrival in'], ['X', 'Accept a cut'], ['K', 'Keep'], ['R', 'Restore from a list']])}
${group('Board', [['Type', 'Find a balloon'], ['F', 'Fold or open a cluster'], ['Esc', 'Back out'], ['Z', 'Undo']])}
${group('Decide', [['1 2 3', 'Choose an option'], ['/', 'Type in Other'], ['?', 'These keys']])}
</div>`);
  const screen = exploreScreen({ overlay: panelMarkup, hintFor: null });
  addFrame('explore', 'ExploreKeysHelp.dc.html', 'Keyboard help', 720, 520, crop(screen, 720, 0),
    'The ? panel: the one place the keys are written out.');
}

// Moving to Decide: Claude proposes the decisions.
{
  const proposed = [
    { id: 'D1', text: 'Count failed runs as outcomes?', source: ideaChip('Run outcomes', 'user'), kind: 'Contested' },
    { id: 'D2', text: 'Measure a baseline before changing anything?', source: `<span style="display: inline-flex; align-items: center; gap: 6px">${ideaChip('Baseline first', 'claude')}<svg aria-hidden="true" width="18" height="4"><line x1="0" y1="2" x2="18" y2="2" stroke="${tensionRed}" stroke-width="2" stroke-dasharray="4 3"/></svg>${ideaChip('Time per stage', 'user')}</span>`, kind: 'Red line', hovered: true },
    { id: 'D3', text: 'Model per stage or per run?', source: ideaChip('Model per stage', 'user'), kind: 'Contested' },
    { id: 'D4', text: 'Can reuse rate be measured at all?', source: ideaChip('Reuse rate', 'claude'), kind: 'Contested' },
    { id: 'D5', text: 'When are lessons offered to a stage?', source: ideaChip('Lesson hit rate', 'claude'), kind: 'Contested' },
  ];
  const rowMarkup = proposed.map((row) => `<li style="display: grid; grid-template-columns: 30px minmax(0, 1fr) auto; column-gap: 12px; align-items: center; padding: 12px 14px; border-radius: 6px; background: ${row.hovered ? token.wash : 'transparent'}; border-bottom: 1px solid ${token.line}">
<span style="font: 600 12px/1 ${fontMono}; color: ${token.inkMuted}">${row.id}</span>
<span style="display: flex; flex-direction: column; gap: 6px; align-items: flex-start"><span style="font: 500 14px/20px ${fontUi}">${row.text}</span><span style="display: flex; align-items: center; gap: 8px">${tag(row.kind)}${row.source}</span></span>
<span style="display: flex; gap: 2px; visibility: ${row.hovered ? 'visible' : 'hidden'}">${ghostButton('Reword', icon('pencil', 13))}${ghostButton('Merge', icon('merge', 13))}${ghostButton('Drop', icon('close', 13))}</span></li>`).join('');
  const assumptionsRow = `<li style="display: grid; grid-template-columns: 30px minmax(0, 1fr) auto; column-gap: 12px; align-items: center; padding: 12px 14px; border-bottom: 1px solid ${token.line}">
<span style="color: ${token.inkMuted}">${icon('chevronRight', 14)}</span><span style="display: flex; flex-direction: column; gap: 4px"><span style="font: 500 14px/20px ${fontUi}">Working assumptions</span>${smallText('Built on without being confirmed · 4')}</span><span></span></li>`;
  const main = card('left: 24px; top: 72px; width: 960px; padding: 26px 30px; display: flex; flex-direction: column; gap: 18px', `<div style="display: flex; flex-direction: column; gap: 6px"><span style="display: flex; align-items: center; gap: 8px; font: 600 12.5px/1 ${fontUi}; color: ${author.claude.ink}">${authorDot('claude')}Claude proposes</span><h2 style="margin: 0; font: 500 22px/28px ${fontDisplay}">Decisions to make</h2></div>
<ol style="list-style: none; margin: 0; padding: 0; border-top: 1px solid ${token.line}">${assumptionsRow}${rowMarkup}</ol>
<div style="display: flex; align-items: center; gap: 10px">${secondaryButton('Add a decision', { leading: icon('plus', 14) })}<span style="margin-left: auto; display: flex; gap: 8px">${secondaryButton('Back to exploring')}${primaryButton('Start deciding')}</span></div>`, { element: 'main', label: 'Decisions to make' });
  const states = Object.fromEntries(prunedKeys.map((key) => [key, ['baselineFirst', 'timePerStage'].includes(key) ? 'focus' : 'calm']));
  const graphMarkup = card('left: 1008px; top: 72px; width: 408px; height: 300px; overflow: hidden', `<div style="position: absolute; inset: 0">${graphLayer({ keys: prunedKeys, scale: decideMiniScale, offsetX: decideMiniOffsetX + 4, offsetY: decideMiniOffsetY + 20, mini: true, strongTension: true, calmLinks: true, states })}</div>`, { element: 'figure', label: 'Board', extra: 'margin: 0' });
  const body = `${topBar('Decide')}${main}${graphMarkup}${holdingPanel('left: 1008px; top: 388px; width: 408px', [['Out of scope', [], { folded: true, count: 4 }], ['Parked', [], { folded: true, count: 2 }], ['Settled', [], { folded: true, count: 4 }]])}`;
  addFrame('explore', 'ExploreToDecide.dc.html', 'Moving to Decide', 1440, 722, body,
    'Moving to Decide: Claude turns red lines and contested ideas into questions, and the unconfirmed ground into one group. Hovering a row lights its source on the board.');
}

// ============ Decide row ============
const d2Why = bodyText('Every later change to a stage will be judged against these figures. Without a baseline, a real gain and a lucky week look the same; with a long one, the fixes the data already points at have to wait.');
const d2Relations = relations([decisionChip('D1', 'Failed runs count'), ideaChip('Time per stage', 'user'), ideaChip('Baseline first', 'claude')], [decisionChip('D3', 'Model per stage or run'), decisionChip('D4', 'Reuse rate measurable')]);
const d2FactRows = [
  { text: 'Median run time swung up to 31% from one week to the next over the last four weeks.', source: 'Run log, 20 Nov to 17 Dec, 412 runs' },
  { text: 'Stage settings changed 9 times in that month, about twice a week.', source: 'Settings history, same period' },
  { text: 'A baseline older than a month says little once the models update.', source: 'Claude’s estimate', unverified: true },
];
const d2OptionA = (options = {}) => optionCard('A', 'Baseline first',
  'Two weeks of untouched runs give every later change a fair yardstick. With run times swinging 31%, one week alone could mislead.',
  'Nothing improves for two weeks, while nine setting changes a month show how much the team wants to move.',
  'D3 must pin models for the two weeks; D4 needs lesson tags first.', options);
const d2OptionB = (options = {}) => optionCard('B', 'Measure while changing',
  'Stages improve from day one, and over months the trend still shows which changes helped.',
  'When three changes land in one week, none can be credited; a 31% swing hides any single gain below it.',
  'D3 becomes moot; D4 can wait until lessons are tagged.', options);
const d2Claude = bodyText('A, narrowed: baseline only time per stage and run outcomes, and let every other figure start now. Two weeks, because one week sits inside the 31% swing.');
const twoColumns = (left, right) => `<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 14px">${left}${right}</div>`;

const rowsAtD2 = [
  { id: 'A', text: 'Working assumptions', state: 'decided' },
  { id: 'D1', text: 'Count failed runs as outcomes?', state: 'decided' },
  { id: 'D2', text: 'Measure a baseline before changing anything?', state: 'focus' },
  { id: 'D3', text: 'Model per stage or per run?', state: 'open' },
  { id: 'D4', text: 'Can reuse rate be measured at all?', state: 'open' },
  { id: 'D5', text: 'When are lessons offered to a stage?', state: 'open' },
];
const graphAtD2 = { states: Object.fromEntries(prunedKeys.map((key) => [key, ['baselineFirst', 'timePerStage'].includes(key) ? 'focus' : 'calm'])), tensions: pullsAgainst, tagLabel: 'D2', tagBetween: ['baselineFirst', 'timePerStage'] };
const d2Header = decisionHeader('D2', 'Measure a baseline before changing anything?');

const d2Sections = (answer = {}, overrides = {}) => [
  overrides.why ?? foldSection('Why this matters', d2Why),
  d2Relations,
  overrides.facts ?? foldSection('Facts checked', facts(d2FactRows)),
  overrides.options ?? twoColumns(d2OptionA(), d2OptionB()),
  overrides.claude ?? calloutClaude(d2Claude),
  foldSection('What would flip it', '', { folded: true, summary: 'A swing below 10% without failed runs' }),
  answerArea(answer),
  ...(overrides.after ?? []),
];

const decideA = decideScreen({ rows: rowsAtD2, progress: '2 / 6', header: d2Header, sections: d2Sections(), graph: graphAtD2 });
const decideHeight = 1088;
addFrame('decide', 'Decide.dc.html', 'Decide: the decision in focus', 1440, decideHeight, decideA,
  'D2 fully informed: why, what it rests on and what rests on it, checked facts with sources, both options with where they lead, Claude’s position, the answer. The count is decided and dropped over all raised.');

// The question is wrong: split.
{
  const before = card('left: 24px; top: 24px; width: 420px; padding: 18px 20px; display: flex; flex-direction: column; gap: 12px', `${decisionHeader('D2', 'Measure a baseline before changing anything?')}
${calloutUser(bodyText('The question is wrong: it mixes which figures need a baseline with how long it runs.'), 'Other')}`, { element: 'div' });
  const proposal = card('left: 476px; top: 24px; width: 440px; padding: 18px 20px; display: flex; flex-direction: column; gap: 12px', `${calloutClaude(`<div style="display: flex; flex-direction: column; gap: 10px">${bodyText('Split it in two:')}<div style="display: grid; grid-template-columns: 36px minmax(0, 1fr); row-gap: 6px; column-gap: 8px; font: 400 13.5px/20px ${fontUi}"><b style="font: 600 12px/20px ${fontMono}">D2a</b><span>Which figures need a baseline?</span><b style="font: 600 12px/20px ${fontMono}">D2b</b><span>How long should the baseline run?</span></div></div>`, 'Claude proposes')}
<div style="display: flex; gap: 8px">${primaryButton('Split', true)}${secondaryButton('Reword instead', { compact: true })}${secondaryButton('Keep as asked', { compact: true })}</div>`, { element: 'div' });
  const listAfter = decisionNav([
    { id: 'A', text: 'Working assumptions', state: 'decided' },
    { id: 'D1', text: 'Count failed runs as outcomes?', state: 'decided' },
    { id: 'D2a', text: 'Which figures need a baseline?', state: 'focus', tag: 'Split from D2' },
    { id: 'D2b', text: 'How long should the baseline run?', state: 'open', tag: 'Split from D2' },
    { id: 'D3', text: 'Model per stage or per run?', state: 'open' },
    { id: 'D4', text: 'Can reuse rate be measured at all?', state: 'open' },
    { id: 'D5', text: 'When are lessons offered to a stage?', state: 'open' },
  ], '2 / 7', { left: 948, top: 24, width: 260 });
  addFrame('decide', 'DecideWrongQuestion.dc.html', 'The question is wrong', 1232, 520, `${before}<div style="position: absolute; left: 448px; top: 110px; color: ${token.inkSubtle}">${icon('arrowRight', 22)}</div>${proposal}${listAfter}`,
    'The question is wrong, typed in Other: Claude proposes a split (or a rewording), and the list takes D2a and D2b.');
}

// An own third option, argued like the others.
{
  const optionC = optionCard('C', 'Compare with the stage’s own last two weeks',
    'No waiting at all, and every change is measured against the most recent normal for that stage.',
    'A stage changed twice in two weeks compares against a mix of both; nine changes a month make that common.',
    'D3 becomes per-stage history; D4 is untouched.', { authorName: 'user', mark: `<span style="display: inline-flex; align-items: center; gap: 6px; font: 600 11.5px/1 ${fontUi}; color: ${author.user.ink}">${authorDot('user')}Own option</span>` });
  const sections = d2Sections({ optionLabels: ['A', 'B', 'C'] }, {
    why: foldSection('Why this matters', d2Why, { folded: true, summary: 'Without one, a real gain and a lucky week look the same' }),
    facts: foldSection('Facts checked', '', { folded: true, summary: '2 checked, 1 unverified' }),
    options: `<div style="display: flex; flex-direction: column; gap: 8px">${foldedOption('A', 'Baseline first', 'two untouched weeks')}${foldedOption('B', 'Measure while changing', 'no baseline')}${optionC}</div>`,
    claude: calloutClaude(bodyText('Now C, with one condition: skip a comparison when the stage changed inside its own window. It keeps the speed of B and most of the fairness of A.'), 'Claude, updated'),
  });
  addFrame('decide', 'DecideOwnOption.dc.html', 'An own option', 1440, 900, decideScreen({ rows: rowsAtD2, progress: '2 / 6', header: d2Header, sections, graph: graphAtD2 }),
    'Neither A nor B: an answer typed in Other becomes option C in the user’s colour, argued like the others, and Claude’s position moves.');
}

// A, but: the own amendment and Claude's reply.
{
  const replyRow = (label, text) => `<div style="display: grid; grid-template-columns: 100px minmax(0, 1fr); column-gap: 12px; align-items: start"><span style="font: 600 12.5px/20px ${fontUi}; color: ${author.claude.ink}">${label}</span><span style="font: 400 13.5px/20px ${fontUi}">${text}</span></div>`;
  const sections = d2Sections({ ownAnswer: 'A, but baseline only time per stage, for one week, not two. Run outcomes can start counting now.' }, {
    why: foldSection('Why this matters', d2Why, { folded: true, summary: 'Without one, a real gain and a lucky week look the same' }),
    facts: foldSection('Facts checked', '', { folded: true, summary: '2 checked, 1 unverified' }),
    options: twoColumns(d2OptionA({ selected: true }), d2OptionB()),
    claude: foldSection('Claude’s position', '', { folded: true, summary: 'A, narrowed to two figures, for two weeks', labelColor: author.claude.ink, dot: authorDot('claude') }),
    after: [calloutClaude(`<div style="display: flex; flex-direction: column; gap: 8px">${replyRow('Agrees', 'Run outcomes needs no baseline: no planned change is judged by it.')}${replyRow('Still disputes', 'One week sits inside the 31% swing, so a gain under a third could be noise.')}${replyRow('Changes', 'D3 becomes a one-week model pin. D4 drops out. It raises D6: is one week enough?')}</div>`, 'Claude, on this answer'),
      `<div style="display: flex; gap: 8px">${primaryButton('Settle D2 with this answer')}${secondaryButton('Revise answer')}</div>`],
  });
  addFrame('decide', 'DecideAnswer.dc.html', 'Decide: an own answer', 1440, decideHeight, decideScreen({ rows: rowsAtD2, progress: '2 / 6', header: d2Header, sections, graph: graphAtD2 }),
    'An amendment typed in Other (“A, but …”), and Claude’s reply: where it agrees, what it still disputes, what the answer changes.');
}

// After the answer: the list moved.
const rowsAfterD2 = [
  { id: 'A', text: 'Working assumptions', state: 'decided' },
  { id: 'D1', text: 'Failed runs count as outcomes', state: 'decided' },
  { id: 'D2', text: 'Baseline only time per stage, for one week', state: 'decided' },
  { id: 'D3', text: 'Pin each stage’s model during the baseline week?', state: 'focus', tag: 'Changed by D2' },
  { id: 'D4', text: 'Can reuse rate be measured at all?', state: 'dropped', note: 'Dropped: reuse rate left the baseline' },
  { id: 'D5', text: 'When are lessons offered to a stage?', state: 'open' },
  { id: 'D6', text: 'Is one week enough when run times swing 31%?', state: 'open', tag: 'New' },
];
const graphAtD3 = { states: Object.fromEntries(prunedKeys.map((key) => [key, ['modelPerStage', 'timePerStage'].includes(key) ? 'focus' : key === 'baselineFirst' ? 'settled' : 'calm'])), tensions: [], extraBuildsOn: [['baselineFirst', 'timePerStage']], tagLabel: 'D3', tagBetween: ['modelPerStage', 'timePerStage'], tagNudge: [-20, 4] };
const d3Header = decisionHeader('D3', 'Pin each stage’s model during the baseline week?');
const d3Changed = `<div style="display: grid; grid-template-columns: 16px minmax(0, 1fr); column-gap: 10px; align-items: start; padding: 10px 12px; border-radius: 6px; background: ${token.wash}"><span style="padding-top: 2px">${icon('leadsTo', 16)}</span>${bodyText('<b style="font-weight: 600">D2 changed this.</b> The baseline is one week of time per stage, so a model switch inside that week would spoil it.')}</div>`;
const d3OptionA = (footer = '') => optionCard('A', 'Pin for the week', 'Every difference in the baseline then comes from the stage itself. A week is short enough that no stage misses much.', 'A model release inside the week is skipped, and the first comparison after it mixes two changes.', 'D6 can be judged on clean data.', { footer });
const d3OptionB = (footer = '') => optionCard('B', 'Let models change, log each switch', 'Nothing is held back, and the log still says which model ran each stage.', 'With one week of data, a single switch leaves too few runs on either side to compare.', 'D6 almost surely needs a longer week.', { footer });
const d3Sections = (overrides = {}) => [
  d3Changed,
  overrides.why ?? foldSection('Why this matters', bodyText('A stage that changes model mid-week changes its speed with it, and the baseline would credit the model, not the stage.')),
  relations([decisionChip('D2', 'One-week baseline'), ideaChip('Model per stage', 'user'), ideaChip('Time per stage', 'user')], [decisionChip('D6', 'Is one week enough')]),
  overrides.facts ?? foldSection('Facts checked', '', { folded: true, summary: '2 checked' }),
  overrides.options ?? twoColumns(d3OptionA(), d3OptionB()),
  overrides.claude ?? calloutClaude(bodyText('A. The week is short, and the point of a baseline is that one thing varies at a time.')),
  answerArea(),
];
addFrame('decide', 'DecideAfter.dc.html', 'Decide: after the answer', 1440, 924, decideScreen({ rows: rowsAfterD2, progress: '4 / 7', header: d3Header, sections: d3Sections(), graph: graphAtD3, holding: [['Out of scope', 4], ['Parked', 2], ['Settled', 5]] }),
  'Settling D2 reshapes the list: D3 reworded, D4 dropped, D6 raised; 4 / 7. The red line resolves and Baseline first settles.');

// Waiting on a fact.
const waitingFacts = [
  { text: 'How often a model release landed inside a week over the last quarter.', source: 'Vendor release notes and run log, 12 weeks', checking: true },
  { text: 'Every stage ran one model the whole of last week.', source: 'Run log, 11 to 17 Dec' },
];
const restsOnUnchecked = `<div style="display: grid; grid-template-columns: 16px minmax(0, 1fr); column-gap: 10px; align-items: center; border-top: 1px dashed ${token.lineStrong}; padding-top: 8px"><span style="color: ${token.inkMuted}">${icon('dashedCircle', 16)}</span>${smallText('Rests on the fact being checked')}</div>`;
{
  const rows = rowsAfterD2.map((row) => row.id === 'D3' ? { ...row, state: 'checking', note: 'Checking a fact' } : row.id === 'D6' ? { ...row, state: 'focus', tag: undefined } : row);
  const sections = d3Sections({
    why: foldSection('Why this matters', '', { folded: true, summary: 'A mid-week switch credits the model, not the stage' }),
    facts: foldSection('Facts checked', facts(waitingFacts)),
    options: twoColumns(d3OptionA(restsOnUnchecked), d3OptionB(restsOnUnchecked)),
    claude: calloutClaude(bodyText('Waiting on the release count before taking a side.')),
  });
  sections.splice(1, 0, calloutUser(bodyText('Check first how often a model release lands mid-week.'), 'Other'));
  const meanwhile = `<div style="padding: 10px 10px 4px; border-top: 1px solid ${token.line}; margin-top: 8px">${secondaryButton('Meanwhile: D6', { compact: true, trailing: icon('arrowRight', 13) })}</div>`;
  const screen = `${topBar('Decide')}
${decisionNav(rows.map((row) => row.id === 'D6' ? { ...row, state: 'open' } : row), '4 / 7', { footer: meanwhile })}
${decisionCard(decisionHeader('D3', 'Pin each stage’s model during the baseline week?', tag('Waiting on a fact', { leading: spinner })), sections)}
${decideMiniGraph(graphAtD3)}
${foldedHoldingPanel(72 + decideMiniHeight + 16, [['Out of scope', 4], ['Parked', 2], ['Settled', 5]])}`;
  addFrame('decide', 'DecideWaiting.dc.html', 'Waiting on a fact', 1440, 1100, screen,
    'Waiting on a fact, asked for in Other: the fact being checked, the options that rest on it, and a way to D6 meanwhile.');
  const arrivedFacts = [
    { text: 'A model release landed inside a week 2 times in 12 weeks.', source: 'Vendor release notes and run log, 12 weeks', highlight: true },
    { text: 'Every stage ran one model the whole of last week.', source: 'Run log, 11 to 17 Dec' },
  ];
  const arrivedSections = d3Sections({
    why: foldSection('Why this matters', '', { folded: true, summary: 'A mid-week switch credits the model, not the stage' }),
    facts: foldSection('Facts checked', `${facts(arrivedFacts)}<div style="margin-top: 12px">${calloutClaude(bodyText('This changed: pinning costs little, since a release lands in about one week in six. Claude now leans to A.'), 'Claude, on the new fact')}</div>`, { trailing: tag('Just checked') }),
  });
  const arrivedScreen = `${topBar('Decide')}${decisionNav(rowsAfterD2, '4 / 7')}${decisionCard(d3Header, arrivedSections)}${decideMiniGraph(graphAtD3)}`;
  addFrame('decide', 'DecideFactArrived.dc.html', 'The fact arrives', 720, 240, crop(arrivedScreen, 290, 386),
    'The fact arrives: the row resolves and Claude says what it changed.');
}

// Confirming working assumptions in one pass.
{
  const assumptions = [
    ['Stages are the unit everything is measured by', 'Every figure on the board is per stage.', 'confirmed'],
    ['Runs are comparable from week to week', 'The baseline depends on it.', 'confirmed'],
    ['Lessons are offered at plan time', 'Lesson hit rate counts from there.', 'pulled'],
    ['Human edits show in the repository history', 'Human edits is counted from it.', 'confirmed'],
  ];
  const rowMarkup = assumptions.map(([text, reason, state]) => `<li style="display: grid; grid-template-columns: 18px minmax(0, 1fr) auto; column-gap: 12px; align-items: start; padding: 12px 4px; border-bottom: 1px solid ${token.line}; ${state === 'pulled' ? 'opacity: 1' : ''}">
<span style="width: 16px; height: 16px; margin-top: 2px; border-radius: 4px; display: flex; align-items: center; justify-content: center; ${state === 'pulled' ? `border: 1px dashed ${token.lineStrong};` : `background: ${token.ink}; color: #ffffff;`}">${state === 'pulled' ? '' : icon('check', 11, 'currentColor', 3)}</span>
<span style="display: flex; flex-direction: column; gap: 2px"><span style="font: 500 13.5px/20px ${fontUi}; ${state === 'pulled' ? `color: ${token.inkMuted};` : ''}">${text}</span>${smallText(reason)}</span>
<span>${state === 'pulled' ? tag('Into D5', { leading: icon('arrowRight', 12) }) : ghostButton('Pull out')}</span></li>`).join('');
  const sections = [`<ul style="list-style: none; margin: 0; padding: 0; border-top: 1px solid ${token.line}">${rowMarkup}</ul>`,
    `<div style="display: flex; gap: 8px">${primaryButton('Confirm 3')}${secondaryButton('Talk them through')}</div>`];
  const rows = [
    { id: 'A', text: 'Working assumptions', state: 'focus' },
    { id: 'D1', text: 'Count failed runs as outcomes?', state: 'open' },
    { id: 'D2', text: 'Measure a baseline before changing anything?', state: 'open' },
    { id: 'D3', text: 'Model per stage or per run?', state: 'open' },
    { id: 'D4', text: 'Can reuse rate be measured at all?', state: 'open' },
    { id: 'D5', text: 'When are lessons offered to a stage?', state: 'open', fresh: true },
  ];
  const screen = `${topBar('Decide')}${decisionNav(rows, '0 / 6')}${decisionCard(decisionHeader('A', 'Working assumptions'), sections)}${decideMiniGraph({ states: Object.fromEntries(prunedKeys.map((key) => [key, 'calm'])), tensions: pullsAgainst })}`;
  addFrame('decide', 'DecideAssumptions.dc.html', 'Assumptions in one pass', 1000, 470, crop(screen, 0, 56),
    'The working assumptions, confirmed in one pass; one pulled out joins D5, the decision it belongs to.');
}

// A new idea while deciding.
{
  const flakyPosition = { flakyTests: { x: 870, y: 560 } };
  const graph = { ...graphAtD3, extraKeys: ['flakyTests'], states: { ...graphAtD3.states, flakyTests: 'fresh' }, extraBuildsOn: [['baselineFirst', 'timePerStage'], ['flakyTests', 'reworkLoops']], positions: flakyPosition };
  const arrival = card(`left: 1016px; top: ${72 + decideMiniHeight + 16}px; width: ${decideMiniWidth}px; padding: 12px 14px; display: flex; flex-direction: column; gap: 10px`, `<h2 style="margin: 0; display: flex; align-items: center; gap: 8px; font: 600 13px/1 ${fontUi}">Arrived${countText(1)}</h2>
<div style="display: flex; align-items: center; gap: 8px"><span style="height: 28px; padding: 0 12px; display: inline-flex; align-items: center; border-radius: 999px; border: 1px solid ${author.user.bar}; background: ${author.user.fill}; font: 500 13px/1 ${fontUi}; color: ${author.user.ink}">Flaky tests</span><span style="margin-left: auto; display: flex; gap: 6px">${secondaryButton('Explore it', { compact: true })}${ghostButton('Later')}</span></div>`, { element: 'section', label: 'Arrived' });
  const screen = `${topBar('Decide', { badges: { Explore: `<span style="width: 6px; height: 6px; border-radius: 50%; background: ${author.user.bar}"></span>` } })}${decisionNav(rowsAfterD2, '4 / 7')}${decisionCard(d3Header, d3Sections())}${decideMiniGraph(graph)}${arrival}`;
  addFrame('decide', 'DecideNewIdea.dc.html', 'A new idea while deciding', 452, 452, crop(screen, 988, 0, 1040),
    'A new idea mid-decision lands on the board and in Arrived; D3 stays open. Explore it, then the phase control brings you back to D3.');
}

// A parked decision, and where it ends up.
{
  const rows = rowsAfterD2.map((row) => row.id === 'D5' ? { ...row, state: 'parked', pill: pillFor.Parked() } : row);
  const nav = decisionNav(rows, '4 / 7', { left: 24, top: 24, width: 260 });
  const parkInput = `<div style="position: absolute; left: 340px; top: 24px; width: 380px">${calloutUser(bodyText('Park D5: it waits on the lesson design, which is not settled yet.'), 'Other')}</div>`;
  const planSnippet = card('left: 340px; top: 150px; width: 380px; padding: 18px 20px; display: flex; flex-direction: column; gap: 10px', `<span style="display: flex; align-items: center; gap: 6px; font: 500 12px/1 ${fontUi}; color: ${token.inkMuted}">${icon('document', 14)}In the plan</span>
<h3 style="margin: 0; font: 500 18px/24px ${fontDisplay}">Open points</h3>
<div style="display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: 12px; align-items: start; padding-top: 10px; border-top: 1px solid ${token.line}"><span style="display: flex; flex-direction: column; gap: 2px"><span style="font: 600 13.5px/20px ${fontUi}">When are lessons offered to a stage?</span>${smallText('Lesson hit rate counts from that moment.')}</span>${pillFor.Open()}</div>`, { element: 'div' });
  addFrame('decide', 'DecideParked.dc.html', 'A parked decision', 744, 610, `${nav}${parkInput}<div style="position: absolute; left: 296px; top: 220px; color: ${token.inkSubtle}">${icon('arrowRight', 22)}</div>${planSnippet}`,
    'Parking, typed in Other: the decision keeps its place with the pause mark and is not counted; the plan carries it as an open point.');
}

// Reopening a decided point.
{
  const rows = [
    { id: 'A', text: 'Working assumptions', state: 'decided' },
    { id: 'D1', text: 'Count failed runs as outcomes?', state: 'reopened', tag: 'Reopened', note: 'Was: failed runs count' },
    { id: 'D2', text: 'Baseline only time per stage, for one week', state: 'decided', tag: 'Check again: rests on D1' },
    { id: 'D3', text: 'Pin each stage’s model during the baseline week', state: 'decided' },
    { id: 'D4', text: 'Can reuse rate be measured at all?', state: 'dropped', note: 'Dropped: reuse rate left the baseline' },
    { id: 'D5', text: 'When are lessons offered to a stage?', state: 'parked' },
    { id: 'D6', text: 'Is one week enough when run times swing 31%?', state: 'decided', tag: 'Check again: rests on D1' },
  ];
  const header = decisionHeader('D1', 'Count failed runs as outcomes?', tag('Reopened'));
  const sections = [
    `<div style="display: grid; grid-template-columns: 16px minmax(0, 1fr); column-gap: 10px; align-items: start; padding: 10px 12px; border-radius: 6px; background: ${token.wash}"><span style="padding-top: 2px">${icon('history', 16)}</span>${bodyText('<b style="font-weight: 600">Was decided:</b> failed runs count as outcomes. D2 and D6 rest on it.')}</div>`,
    calloutUser(bodyText('Abandoned runs should not count: they were stopped on purpose, not failed.'), 'Why reopen'),
  ];
  const screen = `${topBar('Decide')}${decisionNav(rows, '4 / 7')}${decisionCard(header, sections)}`;
  addFrame('decide', 'DecideReopen.dc.html', 'Reopening a decision', 1000, 640, crop(screen, 0, 56),
    'Reopening D1: it asks again, what rested on it is marked to check, and the count goes back from 5 / 7 to 4 / 7.');
}

// All decisions settled.
{
  const rows = [
    { id: 'A', text: 'Working assumptions', state: 'decided' },
    { id: 'D1', text: 'Failed runs count; abandoned runs do not', state: 'decided' },
    { id: 'D2', text: 'Baseline only time per stage, for one week', state: 'decided' },
    { id: 'D3', text: 'Pin each stage’s model during the baseline week', state: 'proposed', pill: pillFor.Proposed() },
    { id: 'D4', text: 'Can reuse rate be measured at all?', state: 'dropped', note: 'Dropped: reuse rate left the baseline' },
    { id: 'D5', text: 'When are lessons offered to a stage?', state: 'parked', pill: pillFor.Parked() },
    { id: 'D6', text: 'One week, checked against the second', state: 'decided' },
  ];
  const leftItem = (id, text, pill) => `<li style="display: grid; grid-template-columns: 36px minmax(0, 1fr) auto; column-gap: 12px; align-items: center; padding: 12px 0; border-bottom: 1px solid ${token.line}"><span style="font: 600 12px/1 ${fontMono}; color: ${token.inkMuted}">${id}</span><span style="font: 500 13.5px/20px ${fontUi}">${text}</span>${pill}</li>`;
  const sections = [
    bodyText('5 of 7 points are decided or dropped. Two go to the plan as they stand:'),
    `<ul style="list-style: none; margin: 0; padding: 0; border-top: 1px solid ${token.line}">${leftItem('D3', 'Pin each stage’s model during the baseline week', pillFor.Proposed())}${leftItem('D5', 'When are lessons offered to a stage?', pillFor.Parked())}</ul>`,
    `<div style="display: flex; gap: 8px">${primaryButton('Write the plan')}${secondaryButton('Settle D3 first')}</div>`,
  ];
  const screen = `${topBar('Decide')}${decisionNav(rows, '5 / 7')}${decisionCard(`<h2 style="margin: 0; font: 500 22px/28px ${fontDisplay}">Ready for the plan</h2>`, sections)}${decideMiniGraph({ states: {}, tensions: [], extraBuildsOn: [['baselineFirst', 'timePerStage']] })}`;
  addFrame('decide', 'DecideDone.dc.html', 'All decisions handled', 1440, 640, screen,
    'Every point handled: what is still Proposed or Parked is named, and the step to Plan.');
}

// ============ Plan row ============
const cite = (number) => `<a href="#decision-${number}" style="margin-left: 3px; font: 500 11.5px/1 ${fontMono}; color: ${token.inkSubtle}; text-decoration: none">#${number}</a>`;
const cites = (...numbers) => numbers.map(cite).join('');
const planH2 = (text) => `<h2 style="margin: 0; font: 500 21px/26px ${fontDisplay}">${text}</h2>`;
const planP = (html) => `<p style="margin: 0; font: 400 13.5px/21px ${fontUi}; color: ${token.ink}">${html}</p>`;
const stageBox = (name, note, dashed = false) => `<div style="height: 60px; box-sizing: border-box; padding: 0 12px; display: flex; flex-direction: column; justify-content: center; gap: 4px; border-radius: 6px; border: 1px ${dashed ? 'dashed' : 'solid'} ${dashed ? token.lineStrong : token.ink}; background: ${token.surface}"><span style="font: 600 13.5px/1.2 ${fontUi}">${name}</span><span style="font: 400 12px/1.2 ${fontUi}; color: ${token.inkMuted}">${note}</span></div>`;
const figureTag = (text) => tag(text, { chip: true, leading: `<span aria-hidden="true" style="width: 6px; height: 6px; border-radius: 50%; background: ${token.ink}"></span>`, color: token.ink });
const stageColumn = (box, tags) => `<div style="display: flex; flex-direction: column; align-items: stretch">${box}<div style="align-self: center; width: 1px; height: 16px; background: ${token.lineStrong}"></div><div style="display: flex; flex-direction: column; align-items: center; gap: 6px">${tags.map(figureTag).join('')}</div></div>`;
const stageArrow = `<div style="height: 60px; display: flex; align-items: center; justify-content: center; color: ${token.inkSubtle}">${icon('arrowRight', 16)}</div>`;
const runDiagram = `<figure aria-label="A run through its stages, with the figures recorded where they arise" style="margin: 0; padding: 20px 22px 22px; border-radius: 8px; background: ${token.ground}; border: 1px solid ${token.line}; display: flex; flex-direction: column; gap: 12px">
<div style="display: grid; grid-template-columns: minmax(0, 4fr) minmax(0, 1fr); column-gap: 24px"><div style="height: 28px; display: flex; align-items: center; justify-content: center; border: 1px solid ${token.lineStrong}; border-bottom: none; border-radius: 6px 6px 0 0; font: 500 12px/1 ${fontUi}; color: ${token.inkMuted}">Every stage records its start, end, tokens and model</div><div></div></div>
<div style="display: grid; grid-template-columns: minmax(0, 1fr) 24px minmax(0, 1fr) 24px minmax(0, 1fr) 24px minmax(0, 1fr) 24px minmax(0, 1fr); align-items: start">
${stageColumn(stageBox('Plan', 'lessons are offered'), ['Lessons offered'])}${stageArrow}${stageColumn(stageBox('Build', 'the change is made'), ['Lessons used'])}${stageArrow}${stageColumn(stageBox('Review', 'may send it back'), ['Findings by kind', 'Rework loop'])}${stageArrow}${stageColumn(stageBox('Merge', 'the run ends'), ['Run outcome'])}${stageArrow}${stageColumn(stageBox('After merge', 'seven days', true), ['Human edits'])}
</div></figure>`;
const tableGrid = 'display: grid; grid-template-columns: 140px minmax(0, 1fr) 210px; column-gap: 20px; align-items: baseline';
const planTable = (rows) => `<div role="table" aria-label="What each figure answers" style="display: flex; flex-direction: column">
<div role="row" style="${tableGrid}; padding: 0 0 8px; border-bottom: 1px solid ${token.lineStrong}; font: 600 12px/16px ${fontUi}; color: ${token.inkMuted}"><span role="columnheader">Figure</span><span role="columnheader">What it answers</span><span role="columnheader">Recorded</span></div>
${rows.map(([name, question, where, numbers, mark]) => `<div role="row" style="${tableGrid}; padding: 8px 0; border-bottom: 1px solid ${token.line}; font: 400 13px/19px ${fontUi}"><span role="cell" style="font-weight: 600">${name}</span><span role="cell">${question}${cites(...numbers)}</span><span role="cell" style="display: flex; align-items: center; justify-content: space-between; gap: 8px; color: ${token.inkMuted}">${where}${mark ? pillFor[mark]() : ''}</span></div>`).join('')}
</div>`;
const tableRows = [
  ['Run outcome', 'Did the run land, fail or get abandoned?', 'When the run ends', [1]],
  ['Time per stage', 'Where does a run spend its time?', 'Each stage’s start and end', [2, 4]],
  ['Tokens and model', 'What did each stage cost, and on which model?', 'Each stage', [5]],
  ['Rework loops', 'How often does review send work back?', 'Each return from review', [3]],
  ['Review findings', 'What does review catch, by kind?', 'Review', []],
  ['Lesson hit rate', 'Are the lessons offered to a stage used?', 'Plan and build', [3, 10]],
  ['Human edits', 'How much does a person change after merge?', 'Seven days after merge', [6]],
  ['Reuse rate', 'How often is earlier work reused?', 'Not yet', [7], 'Open'],
];
const closingList = (rows) => `<ul style="list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px">${rows.map(([name, reason]) => `<li style="display: flex; flex-direction: column; gap: 2px"><span style="font: 600 13.5px/20px ${fontUi}">${name}</span><span style="font: 400 13px/19px ${fontUi}; color: ${token.inkMuted}">${reason}</span></li>`).join('')}</ul>`;
const planDecisionList = [
  ['Record every run’s outcome; failed runs count, abandoned runs do not.'],
  ['Store facts with timestamps; durations, rates and averages are computed when asked.'],
  ['Read lesson hit rate beside rework loops, never alone.'],
  ['Record time per stage, not only per run.'],
  ['Log the model and its tokens per stage.'],
  ['Count human edits for seven days after merge.'],
  ['Reuse rate waits until lessons carry a tag.', 'Open'],
  ['Baseline only time per stage, for one week, before any stage changes.'],
  ['Pin each stage’s model during the baseline week.', 'Proposed'],
  ['When lessons are offered to a stage.', 'Open'],
];
function planScreen(options = {}) {
  const { readingParagraphs, deck, updatedMark = '', decisionHighlight = null, popoverMarkup = '' } = options;
  const aside = `<aside aria-label="Decisions" style="display: flex; flex-direction: column; gap: 12px; padding: 18px 18px 16px; border-radius: 8px; background: ${token.ground}; border: 1px solid ${token.line}; align-self: start">
<h2 style="margin: 0; font: 600 13px/1.3 ${fontUi}">Decisions</h2>
<ol style="list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px">${planDecisionList.map(([text, mark], index) => `<li id="decision-${index + 1}" style="display: grid; grid-template-columns: 24px minmax(0, 1fr); column-gap: 8px; align-items: start; ${decisionHighlight === index + 1 ? `margin: -4px -6px; padding: 4px 6px; border-radius: 6px; background: ${token.surface}; box-shadow: inset 0 0 0 1px ${token.lineStrong};` : ''}"><span style="font: 600 12px/19px ${fontMono}; color: ${token.inkMuted}">${index + 1}</span><span style="display: flex; flex-direction: column; align-items: flex-start; gap: 5px"><span style="font: 400 13px/19px ${fontUi}">${text}</span>${mark ? pillFor[mark]() : ''}</span></li>`).join('')}</ol>
</aside>`;
  return `${topBar('Plan')}
${card('left: 24px; top: 72px; width: 1392px; height: 1400px; padding: 48px 60px; display: grid; grid-template-columns: minmax(0, 1fr) 300px; column-gap: 56px', `<article style="display: flex; flex-direction: column; gap: 36px; min-width: 0">
<header style="display: flex; flex-direction: column; gap: 12px">${updatedMark}
<h1 style="margin: 0; font: 500 34px/40px ${fontDisplay}; letter-spacing: -0.02em">Run statistics: what each run leaves behind</h1>
<p style="margin: 0; font: 400 15px/23px ${fontUi}; color: ${token.inkMuted}">${deck ?? 'Every run records a small set of facts at the moment they happen. Read together, they show whether a change made runs better, cheaper or faster; the first week after this ships is the yardstick later changes are held against.'}</p>
</header>
<section style="display: flex; flex-direction: column; gap: 14px">${planH2('How a run is recorded')}
${planP(`A run passes through four stages. Each records the same few facts, and three add their own where they arise${cites(2, 4, 5)}. One more fact is taken a week after the merge, once a person has had time to change the result${cite(6)}.`)}
${runDiagram}</section>
<section style="display: flex; flex-direction: column; gap: 14px">${planH2('What each figure answers')}${planTable(tableRows)}</section>
<section style="display: flex; flex-direction: column; gap: 12px">${planH2('How the figures are read')}${(readingParagraphs ?? defaultReading).join('')}</section>
<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); column-gap: 32px; padding-top: 24px; border-top: 1px solid ${token.line}">
<section style="display: flex; flex-direction: column; gap: 12px">${planH2('Out of scope')}${closingList([['Leaderboard', 'The figures judge stages, not people.'], ['Cache hits', 'Token cost already shows the saving.'], ['Per-user cost and energy use', 'No decision waits on them.']])}</section>
<section style="display: flex; flex-direction: column; gap: 12px">${planH2('Later')}${closingList([['Prompt diffs', 'Useful once stages change often enough to compare.'], ['Escalation rate', 'Needs a rule for what counts as escalating.']])}</section>
<section style="display: flex; flex-direction: column; gap: 12px">${planH2('Open risks')}${closingList([['One week may be too short', 'Run times swing up to 31%; the second week is checked against the first.'], ['Reuse rate stays blind', 'Until lessons carry a tag, reuse cannot be traced.']])}</section>
</div></article>${aside}`, { element: 'div' })}
${popoverMarkup}`;
}
const defaultReading = [
  planP(`<b style="font-weight: 600">Facts, not figures.</b> Only timestamps and counts are stored. Durations, rates and averages are computed when someone asks, so a new question never needs a new log${cite(2)}.`),
  planP(`<b style="font-weight: 600">One baseline week.</b> Before any stage changes, one week of time per stage is recorded with each stage’s model held fixed${cites(8, 9)}. A change to a stage is judged against that week; run outcomes and the other figures count from day one.`),
  planP(`<b style="font-weight: 600">In pairs, never alone.</b> Lesson hit rate is read beside rework loops: lessons that are used but do not cut rework are noise${cite(3)}. Token cost is read beside run outcome, so a cheaper model that fails more shows as dearer${cites(1, 5)}.`),
];
const planHeight = 1496;
addFrame('plan', 'Plan.dc.html', 'Plan', 1440, planHeight, planScreen(),
  'The plan: the finished design document a builder starts from. Each #n cites the numbered decision on the right; only what is not decided carries a mark.');

// Reading a decision from the plan.
{
  const popoverMarkup = popover('left: 640px; top: 1170px; width: 360px', `<div style="display: flex; flex-direction: column; gap: 10px"><span style="display: flex; align-items: center; gap: 8px"><b style="font: 600 12px/1 ${fontMono}; color: ${token.inkMuted}">#3</b><span style="font: 600 13.5px/20px ${fontUi}">Read lesson hit rate beside rework loops, never alone.</span></span>
${smallText('Why: lessons that are used but do not cut rework are noise. Decided in D2’s discussion, from the pinned idea Lesson hit rate.')}
<div style="display: flex; gap: 8px">${secondaryButton('Reopen in Decide', { compact: true, trailing: icon('arrowRight', 13) })}</div></div>`);
  const hoveredCite = defaultReading[2].replace(`color: ${token.inkSubtle}; text-decoration: none">#3`, `color: ${token.link}; background: ${token.linkTint}; border-radius: 4px; padding: 1px 3px; text-decoration: none">#3`);
  addFrame('plan', 'PlanCitation.dc.html', 'Reading a decision', 964, 384, crop(planScreen({ popoverMarkup, readingParagraphs: [defaultReading[0], defaultReading[1], hoveredCite] }), 60, 980, planHeight),
    'A citation opened: the decision, its reason, and the way back to Decide.');
}

// A plan with gaps.
{
  addFrame('plan', 'PlanGaps.dc.html', 'A plan with gaps', 964, 350, crop(planScreen({ readingParagraphs: [
    defaultReading[0],
    planP(`<b style="font-weight: 600">One baseline week.</b> Before any stage changes, one week of time per stage is recorded${cite(8)}, each stage’s model held fixed ${pillFor.Proposed()}${cite(9)}. A change to a stage is judged against that week.`),
    defaultReading[2],
  ] }), 60, 880, planHeight),
    'Gaps read as gaps: a Proposed point marked inside the sentence it qualifies, an Open one in the table.');
}

// The plan after a late change.
{
  const updatedMark = `<span style="display: flex; align-items: center; gap: 8px; font: 400 12px/16px ${fontUi}; color: ${token.inkMuted}">${icon('history', 13)}Updated 19 Dec ${linkButton('History')}</span>`;
  addFrame('plan', 'PlanUpdated.dc.html', 'After a late change', 964, 280, crop(planScreen({ updatedMark, deck: 'Every run records a small set of facts at the moment they happen. Read together, they show whether a change made runs better, cheaper or faster. Runs stopped on purpose are left out of every figure.' }), 60, 100, planHeight),
    'After a late change (D1 reopened), the document is rewritten in place. Only a quiet updated line, with its history kept elsewhere.');
}

// Ending the session.
{
  const choice = (iconName, title, detail, selected = false) => `<label style="display: grid; grid-template-columns: 18px 20px minmax(0, 1fr); column-gap: 10px; align-items: start; padding: 12px 14px; border-radius: 6px; border: 1px solid ${selected ? token.signal : token.lineStrong}; box-shadow: ${selected ? `inset 0 0 0 1px ${token.signal}` : 'none'}; background: ${token.surface}; cursor: pointer">
<span style="width: 16px; height: 16px; margin-top: 2px; box-sizing: border-box; border-radius: 50%; border: ${selected ? `5px solid ${token.signal}` : `1.5px solid ${token.lineStrong}`}"></span><span style="padding-top: 1px; color: ${token.inkMuted}">${icon(iconName, 17)}</span><span style="display: flex; flex-direction: column; gap: 2px"><span style="font: 600 13.5px/20px ${fontUi}">${title}</span>${smallText(detail)}</span></label>`;
  const body = card('left: 24px; top: 24px; width: 560px; padding: 22px 24px; display: flex; flex-direction: column; gap: 14px', `<h2 style="margin: 0; font: 500 22px/28px ${fontDisplay}">End the session</h2>
<div style="display: flex; flex-direction: column; gap: 8px">${choice('inbox', 'Keep it here', 'The board and plan stay in this session.')}${choice('document', 'Move into a project’s documents', 'docs/research/statistics/plan.md', true)}${choice('hammer', 'Hand to a build session', 'The plan becomes the build’s brief.')}</div>
<div style="display: flex; gap: 8px; justify-content: flex-end">${secondaryButton('Cancel')}${primaryButton('Move the plan')}</div>`, { element: 'div' });
  addFrame('plan', 'PlanEnd.dc.html', 'Ending the session', 608, 400, body,
    'Ending: where the result goes.');
}

// The session converging, dots only.
{
  const extraWide = [{ x: 980, y: 520, author: 'claude' }, { x: 60, y: 600, author: 'user' }, { x: 960, y: 620, author: 'claude' }, { x: 560, y: 640, author: 'user' }, { x: 40, y: 120, author: 'claude' }];
  const dotGraph = ({ keys, tensions, extra = [], squeeze = 1 }) => {
    const squeezed = (node) => [520 + (node.x - 520) * squeeze, 360 + (node.y - 360) * squeeze];
    const all = [...keys.map((key) => ideas[key]), ...extra].map(squeezed);
    const minX = Math.min(...all.map(([x]) => x)); const maxX = Math.max(...all.map(([x]) => x));
    const minY = Math.min(...all.map(([, y]) => y)); const maxY = Math.max(...all.map(([, y]) => y));
    const scale = 0.3;
    const offsetX = (448 - (maxX - minX) * scale) / 2 - minX * scale; const offsetY = (196 - (maxY - minY) * scale) / 2 - minY * scale;
    const place = (node) => { const [x, y] = squeezed(node); return [Math.round(x * scale + offsetX), Math.round(y * scale + offsetY)]; };
    const visible = new Set(keys);
    const links = buildsOn.filter(([a, b]) => visible.has(a) && visible.has(b)).map(([a, b]) => { const [x1, y1] = place(ideas[a]); const [x2, y2] = place(ideas[b]); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="rgba(24, 24, 24, 0.22)" stroke-width="1.2"/>`; }).join('');
    const red = tensions.map(([a, b]) => { const [x1, y1] = place(typeof a === 'string' ? ideas[a] : a); const [x2, y2] = place(typeof b === 'string' ? ideas[b] : b); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${tensionRed}" stroke-width="1.6" stroke-dasharray="5 4"/>`; }).join('');
    const dots = [...keys.map((key) => ideas[key]), ...extra].map((node) => { const [x, y] = place(node); const radius = node.weight ? 4 + node.weight * 1.6 : 5; return `<circle cx="${x}" cy="${y}" r="${radius}" fill="${author[node.author].bar}" stroke="${node.author === 'folded' ? token.lineStrong : author[node.author].ink}" stroke-opacity="0.35"/>`; }).join('');
    return `<svg aria-hidden="true" width="100%" height="100%" style="position: absolute; inset: 0">${links}${red}${dots}</svg>`;
  };
  const panel = (label, inner) => `<figure style="position: relative; margin: 0; height: 232px; background: ${token.surface}; border: 1px solid ${token.lineStrong}; border-radius: 8px; overflow: hidden"><div style="position: absolute; left: 0; top: 0; right: 0; bottom: 36px">${inner}</div><figcaption style="position: absolute; left: 14px; bottom: 12px; font: 500 12px/1 ${fontUi}; color: ${token.inkMuted}">${label}</figcaption></figure>`;
  const body = `<div style="position: absolute; left: 24px; top: 24px; right: 24px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); column-gap: 24px">
${panel('Wide', dotGraph({ keys: fullKeys, extra: extraWide, tensions: [['baselineFirst', 'timePerStage'], ['leaderboard', 'reuseRate'], [extraWide[0], 'reworkLoops']] }))}
${panel('Pruned', dotGraph({ keys: prunedKeys, tensions: [['baselineFirst', 'timePerStage']] }))}
${panel('Settled', dotGraph({ keys: prunedKeys.filter((key) => key !== 'baselineFirst'), tensions: [], squeeze: 0.8 }))}</div>`;
  addFrame('plan', 'Convergence.dc.html', 'The session converging', 1440, 280, body,
    'The same board at three moments of one session: wide, pruned to one red line, settled.');
}

// ============ The canvas index ============
const rowTitles = { explore: 'Explore', decide: 'Decide', plan: 'Plan' };
const boards = {};
const notes = {};
const order = [];
let rowTop = 0;
const gap = 80;
for (const rowName of ['explore', 'decide', 'plan']) {
  const rowFrames = frames.filter((frame) => frame.row === rowName);
  let x = 0;
  const rowHeight = Math.max(...rowFrames.map((frame) => frame.height));
  notes[`row-${rowName}`] = { x: 0, y: rowTop - 260, text: rowTitles[rowName], kind: 'title1', maxW: 2400 };
  for (const frame of rowFrames) {
    boards[frame.fileName] = { x, y: rowTop, w: frame.width, h: frame.height, title: frame.title };
    order.push(frame.fileName);
    const noteId = `caption-${frame.fileName.replace('.dc.html', '').toLowerCase()}`;
    notes[noteId] = { x, y: rowTop + frame.height + 40, w: Math.max(320, Math.min(frame.width, 560)), size: 'm', fill: 'gray', text: frame.caption };
    x += frame.width + gap;
  }
  rowTop += rowHeight + 40 + 320 + 420;
}
const canvas = {
  v: 3, createdOnFiles: { v: 1, at: '2026-12-18T12:00:00Z' }, title: 'Brainstorm board: the three phases', launch: { view: 'canvas' }, pages: [],
  boards, order, notes,
  designSystems: [{ title: 'Forge', namespace: 'forge', artifact: 'https://claude.ai/artifact/PBwqaRuYRJ9APrHjX6bPLc', version: null, copiedAt: '2026-12-18T12:00:00Z' }],
};
writeFileSync(outputFolder + 'canvas.json', JSON.stringify(canvas, null, 1));
console.log(frames.map((frame) => `${frame.row} ${frame.fileName} ${frame.width}x${frame.height}`).join('\n'));
