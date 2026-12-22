import { Renderer, type Tokens, parse } from 'marked';
import { escapeHtml } from './markup.ts';
import { AddressUtil } from './utils/AddressUtil.ts';

/** Changes a piece of running text that is already escaped; it never sees code, addresses or the text of a link. */
type MarkText = (escapedText: string) => string;

/** Markdown from outside as markup: raw HTML in it shows as text, and an address that could run a script is left out. */
export function markdownMarkup(markdown: string, markText: MarkText = (escapedText) => escapedText): string {
  return parse(markdown, { async: false, renderer: new OutsideTextRenderer(markText) });
}

class OutsideTextRenderer extends Renderer {
  private isInsideLink = false;

  constructor(private readonly markText: MarkText) {
    super();
  }

  override html({ text, block }: Tokens.HTML | Tokens.Tag): string {
    return block ? `<p>${escapeHtml(text)}</p>\n` : escapeHtml(text);
  }

  override text(token: Tokens.Text | Tokens.Escape): string {
    if ('tokens' in token && token.tokens) return super.text(token);
    const escapedText = this.escaped(token);

    return this.isInsideLink ? escapedText : this.markText(escapedText);
  }

  override link(token: Tokens.Link): string {
    const wasInsideLink = this.isInsideLink;
    this.isInsideLink = true;
    const markup = this.linkMarkup(token);
    this.isInsideLink = wasInsideLink;

    return markup;
  }

  override image(token: Tokens.Image): string {
    const address = withPlainAmpersands(token.href);

    return AddressUtil.isSafeImage(address) ? super.image({ ...token, href: withoutCharacterReferences(address) }) : this.escaped({ type: 'text', raw: token.raw, text: token.text });
  }

  private linkMarkup(token: Tokens.Link): string {
    const address = token.autolink ? token.href : withPlainAmpersands(token.href);

    if (!AddressUtil.isSafeLink(address) || HIDDEN_PROTOCOL.test(address)) return token.autolink ? escapeHtml(token.text) : this.parser.parseInline(token.tokens);

    return super.link({ ...token, href: token.autolink ? address : withoutCharacterReferences(address) });
  }

  /** Marked leaves the text after a raw `<pre>` or `<script>` unescaped, because it expects that tag to be in the page. */
  private escaped(token: Tokens.Text | Tokens.Escape): string {
    return super.text({ ...token, type: 'text', escaped: false });
  }
}

function withPlainAmpersands(address: string): string {
  return address.replaceAll('&amp;', '&');
}

/** Marked keeps `&#58;` as it stands, and the browser would then read `javascript&#58;` as a script. */
const HIDDEN_PROTOCOL = /^[^/?#&]*&#?\w+;/;

function withoutCharacterReferences(address: string): string {
  return address.replaceAll('&', '&amp;');
}
