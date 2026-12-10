// A one-line text with a few marks, for `string` and `text` fields with
// `marks`: an accent word in a heading, say. The document holds only inline
// text, so it is stored as inline HTML (`Hva vi <em>gjør</em>`) with no
// paragraph around it, and anything else pasted in is reduced to text.

import { Node, type Extensions } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';

/** The marks a one-line field can allow. */
export const INLINE_MARKS = ['bold', 'italic', 'underline'] as const;
export type InlineMark = (typeof INLINE_MARKS)[number];

const InlineDocument = Node.create({
  name: 'doc',
  topNode: true,
  content: 'text*'
});

/** Only the marks Sailor knows, from a field definition or a page attribute. */
export function inlineMarks(marks: unknown): InlineMark[] {
  if (!Array.isArray(marks)) return [];
  return INLINE_MARKS.filter((mark) => marks.includes(mark));
}

/**
 * A placeholder is up to the caller: tiptap's marks empty child nodes, and a
 * one-line document has none. `editor.isEmpty` says when to show one.
 */
export function inlineExtensions(marks: InlineMark[]): Extensions {
  return [
    InlineDocument,
    // Text, undo and the allowed marks; no blocks, lists, links or line breaks
    StarterKit.configure({
      document: false,
      paragraph: false,
      heading: false,
      blockquote: false,
      bulletList: false,
      orderedList: false,
      listItem: false,
      listKeymap: false,
      codeBlock: false,
      code: false,
      hardBreak: false,
      horizontalRule: false,
      dropcursor: false,
      gapcursor: false,
      trailingNode: false,
      link: false,
      strike: false,
      bold: marks.includes('bold') ? {} : false,
      italic: marks.includes('italic') ? {} : false,
      underline: marks.includes('underline') ? {} : false
    })
  ];
}

/** The editor's HTML, trimmed, and empty when there is no text. */
export function inlineHtml(html: string, text: string): string {
  return text.trim() ? html.trim() : '';
}
