// The text of a plain text editing surface on the page, with its line breaks. Browsers and
// sites mark lines with <br>, <div>, <p>, list items and other block elements.

/** The parts of a DOM node this reads, so it runs without a DOM. */
export interface TextNodeLike {
  nodeType: number;
  nodeName: string;
  textContent: string | null;
  childNodes: ArrayLike<TextNodeLike>;
}

const TEXT_NODE = 3;

// Elements that sit on a line of their own
const BLOCKS = new Set([
  'ADDRESS',
  'ARTICLE',
  'ASIDE',
  'BLOCKQUOTE',
  'DD',
  'DIV',
  'DL',
  'DT',
  'FIGCAPTION',
  'FIGURE',
  'FOOTER',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'HEADER',
  'LI',
  'MAIN',
  'NAV',
  'OL',
  'P',
  'PRE',
  'SECTION',
  'TABLE',
  'TR',
  'UL'
]);

export function plainText(node: TextNodeLike): string {
  let out = '';
  // A block just ended, so the next text starts a new line
  let afterBlock = false;
  const atLineStart = () => out === '' || out.endsWith('\n');

  const walk = (parent: TextNodeLike) => {
    for (const child of Array.from(parent.childNodes)) {
      if (child.nodeType === TEXT_NODE) {
        const text = child.textContent ?? '';
        // Whitespace that only lays out the HTML, such as between list items
        if (!text.trim() && (afterBlock || atLineStart())) continue;
        if (afterBlock && !atLineStart()) out += '\n';
        afterBlock = false;
        out += text;
      } else if (child.nodeName === 'BR') {
        out += '\n';
        afterBlock = false;
      } else if (BLOCKS.has(child.nodeName)) {
        if (!atLineStart()) out += '\n';
        afterBlock = false;
        walk(child);
        afterBlock = true;
      } else {
        walk(child);
      }
    }
  };
  walk(node);
  return out;
}
