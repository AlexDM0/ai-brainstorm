import { describe, expect, test } from 'bun:test';
import { attributeIsAllowed, elementIsAllowed, withIllustrationAsRoot } from './IllustrationRules.ts';

/** The rules fail closed: what matters is that a normal mock-up needs nothing that is missing here, and that no way to run a script is on the lists. */

const SVG = 'http://www.w3.org/2000/svg';
const HTML = 'http://www.w3.org/1999/xhtml';

describe('elementIsAllowed', () => {
  test.each(['svg', 'g', 'rect', 'path', 'text', 'tspan', 'linearGradient', 'stop', 'clipPath', 'style', 'use', 'foreignObject'])('allows the drawing element %p', (name) => {
    expect(elementIsAllowed(SVG, name)).toBe(true);
  });

  test.each(['script', 'animate', 'set', 'animateTransform', 'feImage', 'iframe', 'constructor'])('refuses the drawing element %p', (name) => {
    expect(elementIsAllowed(SVG, name)).toBe(false);
  });

  test.each(['script', 'iframe', 'img', 'object', 'embed', 'form', 'link', 'meta', 'base', 'template', 'video', 'textarea', 'x-widget'])('refuses the page element %p', (name) => {
    expect(elementIsAllowed(HTML, name)).toBe(false);
  });

  test('refuses an element of any other kind of markup', () => {
    expect(elementIsAllowed('http://www.w3.org/1998/Math/MathML', 'style')).toBe(false);
    expect(elementIsAllowed(null, 'svg')).toBe(false);
    expect(elementIsAllowed('constructor', 'svg')).toBe(false);
  });
});

describe('attributeIsAllowed', () => {
  test.each([['svg', 'viewBox', '0 0 10 10'], ['rect', 'fill', 'url(#shade)'], ['rect', 'style', 'fill: red'], ['g', 'class', 'panel'], ['linearGradient', 'gradientUnits', 'userSpaceOnUse'], ['text', 'text-anchor', 'middle'], ['svg', 'aria-label', 'Layout']])('allows %s %s="%s"', (element, name, value) => {
    expect(attributeIsAllowed(element, name, value)).toBe(true);
  });

  test.each(['onload', 'onclick', 'ONERROR', 'srcdoc', 'src', 'formaction', 'data-decision', 'attributeName', 'popovertarget', 'autofocus'])('refuses the attribute %p', (name) => {
    expect(attributeIsAllowed('rect', name, 'x')).toBe(false);
  });

  test('lets an address name a part of the drawing', () => {
    expect(attributeIsAllowed('use', 'href', '#shape')).toBe(true);
    expect(attributeIsAllowed('linearGradient', 'xlink:href', '#base')).toBe(true);
  });

  test('refuses an address that runs a script or brings markup in from elsewhere', () => {
    expect(attributeIsAllowed('a', 'href', 'javascript:alert(1)')).toBe(false);
    expect(attributeIsAllowed('a', 'xlink:href', 'java\nscript:alert(1)')).toBe(false);
    expect(attributeIsAllowed('use', 'href', 'https://example.org/a.svg#shape')).toBe(false);
    expect(attributeIsAllowed('image', 'href', 'data:text/html,x')).toBe(false);
  });

  test('keeps an ordinary link and picture', () => {
    expect(attributeIsAllowed('a', 'href', 'https://example.org')).toBe(true);
    expect(attributeIsAllowed('image', 'href', 'data:image/png;base64,AAAA')).toBe(true);
  });
});

describe('withIllustrationAsRoot', () => {
  test('gives what a mock-up sets on the root of the document to the mock-up', () => {
    expect(withIllustrationAsRoot(':root { --accent: red; } :ROOT .panel { fill: var(--accent); }')).toBe(':scope { --accent: red; } :scope .panel { fill: var(--accent); }');
  });

  test('leaves a longer name that starts the same way', () => {
    expect(withIllustrationAsRoot('.a:root-part { fill: red; }')).toBe('.a:root-part { fill: red; }');
  });
});
