import { AddressUtil } from './utils/AddressUtil.ts';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';

/** The parts of a mock-up. The elements that animate are left out: they can turn a safe address into a script. */
const ELEMENTS: ReadonlyMap<string | null, ReadonlySet<string>> = new Map([
  [SVG_NAMESPACE, wordSet(`
    svg g defs symbol use switch title desc style a image foreignObject
    path rect circle ellipse line polyline polygon text tspan textPath
    linearGradient radialGradient stop pattern clipPath mask marker filter
    feBlend feColorMatrix feComponentTransfer feComposite feConvolveMatrix feDiffuseLighting feDisplacementMap feDistantLight
    feDropShadow feFlood feFuncA feFuncB feFuncG feFuncR feGaussianBlur feMerge feMergeNode feMorphology feOffset fePointLight
    feSpecularLighting feSpotLight feTile feTurbulence`)],
  [HTML_NAMESPACE, wordSet(`
    div span p br hr h1 h2 h3 h4 h5 h6 strong b em i u s small sub sup mark code pre kbd blockquote a style
    ul ol li dl dt dd table caption colgroup col thead tbody tfoot tr th td figure figcaption
    section article header footer main nav aside label button input select option details summary`)],
]);

const ATTRIBUTES: ReadonlySet<string> = wordSet(`
  id class style title role lang dir xmlns xmlns:xlink xml:space version viewBox preserveAspectRatio target rel
  x y x1 y1 x2 y2 cx cy r rx ry fx fy fr dx dy d points width height rotate textLength lengthAdjust pathLength startOffset method spacing side
  fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-miterlimit
  stroke-dasharray stroke-dashoffset paint-order vector-effect color opacity display visibility overflow transform transform-origin
  shape-rendering text-rendering image-rendering color-interpolation color-interpolation-filters mix-blend-mode
  font font-family font-size font-size-adjust font-stretch font-style font-variant font-weight letter-spacing word-spacing
  text-anchor text-decoration dominant-baseline alignment-baseline baseline-shift writing-mode direction unicode-bidi
  gradientUnits gradientTransform spreadMethod offset stop-color stop-opacity patternUnits patternContentUnits patternTransform
  clip-path clip-rule clipPathUnits mask maskUnits maskContentUnits mask-type
  marker-start marker-mid marker-end markerWidth markerHeight markerUnits refX refY orient
  filter filterUnits primitiveUnits in in2 result stdDeviation flood-color flood-opacity lighting-color mode operator type values
  k1 k2 k3 k4 order kernelMatrix divisor bias targetX targetY edgeMode preserveAlpha surfaceScale specularConstant specularExponent
  diffuseConstant scale xChannelSelector yChannelSelector radius baseFrequency numOctaves seed stitchTiles tableValues slope intercept
  amplitude exponent azimuth elevation z pointsAtX pointsAtY pointsAtZ limitingConeAngle
  align valign border cellpadding cellspacing colspan rowspan span start value placeholder checked disabled selected open`);

const ADDRESS_ATTRIBUTES: ReadonlySet<string> = new Set(['href', 'xlink:href']);

function wordSet(words: string): ReadonlySet<string> {
  return new Set(words.toLowerCase().trim().split(/\s+/));
}

export function elementIsAllowed(namespace: string | null, elementName: string): boolean {
  return ELEMENTS.get(namespace)?.has(elementName.toLowerCase()) ?? false;
}

export function attributeIsAllowed(elementName: string, attributeName: string, value: string): boolean {
  const name = attributeName.toLowerCase();

  return ADDRESS_ATTRIBUTES.has(name) ? addressIsAllowed(elementName.toLowerCase(), value) : ATTRIBUTES.has(name) || name.startsWith('aria-');
}

/** The root of the document is outside the scope of the mock-up's styles, so its variables would reach nothing. */
export function withIllustrationAsRoot(styles: string): string {
  return styles.replace(/:root(?![\w-])/gi, ':scope');
}

/** Outside links and images, an address may only name another part of the drawing. */
function addressIsAllowed(elementName: string, address: string): boolean {
  if (elementName === 'a') return AddressUtil.isSafeLink(address);

  if (elementName === 'image') return AddressUtil.isSafeImage(address);

  return address.trim().startsWith('#');
}
