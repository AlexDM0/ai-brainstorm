import { describe, expect, test } from 'bun:test';
import { marked } from 'marked';
import { markdownMarkup } from './MarkdownMarkup.ts';

/** What matters: nothing from outside becomes an element or a script address, and ordinary markdown is as Marked makes it. */

const ORDINARY_MARKDOWN = `# Storage & "keys"

A [link](https://example.org/?a=1&b=2 "Its title") and <https://example.org/a?b=1&c=2>, https://example.org/bare and a **bold *word***.

| Name | Count |
| :--- | ----: |
| \`a|b\` | 2 < 3 |

- one
  - two &lt;b&gt; &copy;
- [x] done

1. first

\`\`\`html
<b onclick="x()">#D1 [Open]</b>
\`\`\`

> quoted ~~text~~

![A chart](https://example.org/chart.png "Chart")
`;

describe('markdownMarkup', () => {
  test('renders links, tables, code blocks, lists and images as Marked does', () => {
    expect(markdownMarkup(ORDINARY_MARKDOWN)).toBe(marked.parse(ORDINARY_MARKDOWN, { async: false }));
  });

  test.each([
    '<img src=x onerror=alert(1)>',
    'text <img src=x onerror=alert(1)> text',
    '<script>alert(1)</script>',
    'a <script>alert(1)</script>',
    '<iframe src="https://example.org"></iframe>',
    '<div onclick="alert(1)">\n\n<b>x</b>',
    '<pre><img src=x onerror=alert(1)',
    'a <code><img src=x onerror=alert(1)//',
    '[<img src=x onerror=alert(1)>](https://example.org)',
    '| <img src=x onerror=alert(1)> |\n| --- |\n| <b onclick=x> |',
    '&#60;img src=x onerror=alert(1)&#62;',
    '![<img src=x onerror=alert(1)>](javascript:x)',
    '![" onerror="alert(1)](https://example.org/x.png)',
    '[x](https://example.org "\\" onclick=\\"alert(1)")',
    '```"><img/onerror=alert(1)>\nx\n```',
  ])('shows the raw HTML in %p as text', (markdown) => {
    const tags = markdownMarkup(markdown).match(/<[^>]*>/g) ?? [];
    const outsideQuotes = tags.map((tag) => tag.replace(/"[^"]*"/g, ''));

    expect(outsideQuotes.join('')).not.toMatch(/<(script|iframe|div|b)\b|\son\w+/i);
    expect(outsideQuotes.join('')).not.toMatch(/<img(?! src= alt=)/i);
  });

  test('keeps the raw HTML readable', () => {
    expect(markdownMarkup('<b>x</b>')).toBe('<p>&#60;b&#62;x&#60;/b&#62;</p>\n');
  });

  test.each(['[x](javascript:alert(1))', '[x](JaVaScript:alert(1))', '[x](javascript&#58;alert(1))', '[x](&#106;avascript:alert(1))', '<javascript:alert(1)>', '[x]\n\n[x]: javascript:alert(1)', '[x](data:text/html,y)', '![x](javascript:alert(1))'])('gives %p no address that runs', (markdown) => {
    expect(markdownMarkup(markdown)).not.toMatch(/<[^>]*(href|src)=/);
  });

  test('keeps a character reference further on in an address as text', () => {
    expect(markdownMarkup('[x](https://example.org/?a=1&amp;b=&#58;)')).toBe('<p><a href="https://example.org/?a=1&amp;b=&amp;#58;">x</a></p>\n');
  });

  test('keeps the text of a link whose address is refused', () => {
    expect(markdownMarkup('[**spec** & more](javascript:x)')).toBe('<p><strong>spec</strong> &amp; more</p>\n');
  });

  test('marks running text only, never code, an address or the text of a link', () => {
    const markText = (text: string) => text.toUpperCase();

    expect(markdownMarkup('run `code` [link **text**](https://example.org/a) *end*', markText)).toBe('<p>RUN <code>code</code> <a href="https://example.org/a">link <strong>text</strong></a> <em>END</em></p>\n');
  });
});
