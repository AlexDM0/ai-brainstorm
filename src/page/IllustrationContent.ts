import { attributeIsAllowed, elementIsAllowed, withIllustrationAsRoot } from './IllustrationRules.ts';
import { htmlElement } from './markup.ts';

/** A decision's mock-up, with only what the rules allow. */
export function illustrationContent(markup: string): HTMLElement {
  // The content of a template belongs to a document that runs nothing and loads nothing.
  const template = document.createElement('template');
  template.innerHTML = markup;
  keepWhatIsAllowed(template.content);

  // An element of its own is the scope of the mock-up's styles, so they cannot reach the frame that contains it.
  const content = htmlElement('<div class="illustration-content"></div>');
  content.append(template.content);

  return content;
}

/** Works from the parent down, because a refused element, such as a form, can hide its own properties behind its fields. */
function keepWhatIsAllowed(parent: ParentNode & Node): void {
  // A copy: the list itself shrinks with every removal, and a loop over it would skip the element after each one.
  const elements = [...parent.children];

  for (const element of elements) {
    if (elementIsAllowed(element.namespaceURI, String(element.localName))) keepAllowedParts(element);
    else parent.removeChild(element);
  }
}

function keepAllowedParts(element: Element): void {
  const refusedAttributes = [...element.attributes].filter(({ name, value }) => !attributeIsAllowed(element.localName, name, value));

  for (const attribute of refusedAttributes) element.removeAttributeNode(attribute);

  if (element.localName === 'style') element.textContent = stylesOfTheIllustrationOnly(element.textContent ?? '');
  else keepWhatIsAllowed(element);
}

/** The parsed rules are written out again, so a stray brace cannot end the scope early. */
function stylesOfTheIllustrationOnly(styles: string): string {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(withIllustrationAsRoot(styles));
  const rules = [...sheet.cssRules].flatMap((rule) => (ruleStaysInScope(rule) ? [rule.cssText] : []));

  return `@scope (.illustration-content) { ${rules.join('\n')} }`;
}

/** Fonts, key frames and layers have names that the whole page shares. */
function ruleStaysInScope(rule: CSSRule): boolean {
  return rule instanceof CSSStyleRule || (rule instanceof CSSMediaRule && [...rule.cssRules].every(ruleStaysInScope));
}
