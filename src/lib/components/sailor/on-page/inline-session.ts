// One field being edited on the page. The site's element stays as Svelte
// rendered it, hidden; the editing happens in a shallow clone in its place,
// which keeps the element's tag and classes and so its look. When the save is
// done and the page data refreshed, the clone goes and the element, now
// showing the new value, comes back.

import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import TextAlign from '@tiptap/extension-text-align';
import Underline from '@tiptap/extension-underline';
import { Placeholder } from '@tiptap/extensions';
import { PlainBulletList } from 'sailorcms/core/editor/extensions/PlainBulletList';
import { inlineExtensions, inlineHtml, inlineMarks } from 'sailorcms/core/editor/inline';
import type { EditOption, EditType } from 'sailorcms/core/edit/edit-ref';

export interface FieldInfo {
  key: string;
  field: string;
  type: EditType;
  /** The stored value: text, a choice, or a JSON list of file ids for an image field. */
  original: string;
  label: string;
  multiple: boolean;
  /** A block's item key, so the save can revise the page the block is on. */
  owner?: string;
  /** One image of a field that takes several, and where it sits. */
  item?: { id: string; index: number };
  /** What the page shows while the field is empty, greyed out while editing it. */
  placeholder?: string;
  /** A one-line field's allowed formatting: it is edited with those marks only. */
  marks?: string[];
  /** A select field's options. */
  options?: EditOption[];
}

function parseOptions(raw: string | undefined): EditOption[] | undefined {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as EditOption[];
  } catch {
    return undefined;
  }
}

export function fieldInfo(el: HTMLElement): FieldInfo | null {
  const { sailorEdit: key, sailorField: field, sailorType: type } = el.dataset;
  if (!key || !field || !type) return null;
  return {
    key,
    field,
    type: type as EditType,
    original: el.dataset.sailorValue ?? '',
    label: el.dataset.sailorName ?? field,
    multiple: el.dataset.sailorMultiple === 'true',
    owner: el.dataset.sailorOwner,
    placeholder: el.dataset.sailorPlaceholder,
    marks: el.dataset.sailorMarks?.split(','),
    options: parseOptions(el.dataset.sailorOptions),
    ...(el.dataset.sailorItem && {
      item: { id: el.dataset.sailorItem, index: Number(el.dataset.sailorIndex ?? -1) }
    })
  };
}

/** What a field held before an edit, in the form `saveEditField` takes. */
export function storedValue(info: FieldInfo): string | string[] {
  if (info.type !== 'file') return info.original;
  try {
    const ids = JSON.parse(info.original || '[]');
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}

/** The same extensions as the admin's full rich text editor, without images. */
function richTextExtensions(placeholder?: string) {
  return [
    ...(placeholder ? [Placeholder.configure({ placeholder })] : []),
    StarterKit.configure({ link: false, underline: false, bulletList: false }),
    PlainBulletList,
    Link.configure({ openOnClick: false, HTMLAttributes: { class: 'text-primary underline' } }),
    TextAlign.configure({ types: ['heading', 'paragraph'] }),
    Underline
  ];
}

/** Text of a plain text editing surface, with line breaks kept. */
function plainText(node: Node): string {
  let out = '';
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) out += child.textContent ?? '';
    else if (child.nodeName === 'BR') out += '\n';
    else {
      if (out && !out.endsWith('\n') && /^(DIV|P)$/.test(child.nodeName)) out += '\n';
      out += plainText(child);
    }
  }
  return out;
}

function placeCaret(clone: HTMLElement, x: number, y: number) {
  const doc = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  };
  const range = document.createRange();
  const position = doc.caretPositionFromPoint?.(x, y);
  if (position && clone.contains(position.offsetNode)) {
    range.setStart(position.offsetNode, position.offset);
  } else {
    const legacy = document.caretRangeFromPoint?.(x, y);
    if (legacy && clone.contains(legacy.startContainer)) {
      range.setStart(legacy.startContainer, legacy.startOffset);
    } else {
      range.selectNodeContents(clone);
      range.collapse(false);
    }
  }
  range.collapse(true);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

export class InlineSession {
  readonly info: FieldInfo;
  /** Where the editing happens: a clone of the site's element, or a box in the add panel. */
  readonly surface: HTMLElement;
  editor: Editor | null = null;
  /** Edited as one line with a few marks, not as rich text. */
  readonly inline: boolean;
  private dirty = false;
  private editable = 'plaintext-only';
  private restore: () => void;

  /** Edit a field in place: the site's element is hidden and a shallow clone takes its spot. */
  static inPlace(el: HTMLElement, info: FieldInfo, at: { x: number; y: number }): InlineSession {
    const display = el.style.display;
    const clone = el.cloneNode(false) as HTMLElement;
    for (const name of Object.keys(clone.dataset)) {
      if (name.startsWith('sailor')) delete clone.dataset[name];
    }
    clone.classList.add('sailor-edit-active');
    if (info.placeholder) clone.dataset.sailorPlaceholder = info.placeholder;
    el.after(clone);
    el.style.display = 'none';
    return new InlineSession(clone, info, at, () => {
      clone.remove();
      el.style.display = display;
    });
  }

  /** Edit a field the page doesn't show, in a box of the runtime's own. */
  static inPanel(surface: HTMLElement, info: FieldInfo): InlineSession {
    return new InlineSession(surface, info, null, () => surface.replaceChildren());
  }

  private constructor(
    surface: HTMLElement,
    info: FieldInfo,
    at: { x: number; y: number } | null,
    restore: () => void
  ) {
    this.surface = surface;
    this.info = info;
    this.restore = restore;
    const marks = inlineMarks(info.marks);
    this.inline = info.type !== 'wysiwyg' && marks.length > 0;

    if (this.inline) {
      this.editor = new Editor({
        element: { mount: surface },
        extensions: inlineExtensions(marks),
        content: info.original,
        onUpdate: () => (this.dirty = true),
        // The placeholder shows on the surface while there is no text
        onTransaction: ({ editor }) => surface.classList.toggle('sailor-edit-empty', editor.isEmpty)
      });
      surface.classList.toggle('sailor-edit-empty', this.editor.isEmpty);
      const pos = at && this.editor.view.posAtCoords({ left: at.x, top: at.y });
      if (pos) this.editor.commands.setTextSelection(pos.pos);
      this.editor.commands.focus(pos ? null : 'end');
    } else if (info.type === 'wysiwyg') {
      let content: string | object = info.original;
      if (info.original.trim().startsWith('{')) {
        try {
          content = JSON.parse(info.original);
        } catch {
          // Not JSON after all: stored HTML that starts with a brace
        }
      }
      this.editor = new Editor({
        // The surface itself is the editable root, so the site's `.prose > *` rules still apply
        element: { mount: surface },
        extensions: richTextExtensions(info.placeholder),
        content,
        onUpdate: () => (this.dirty = true)
      });
      const pos = at && this.editor.view.posAtCoords({ left: at.x, top: at.y });
      if (pos) this.editor.commands.setTextSelection(pos.pos);
      this.editor.commands.focus(pos ? null : 'end');
    } else {
      surface.textContent = info.original;
      try {
        surface.contentEditable = 'plaintext-only';
      } catch {
        this.editable = 'true';
        surface.contentEditable = 'true';
      }
      surface.addEventListener('input', () => (this.dirty = true));
      surface.addEventListener('paste', (event) => {
        event.preventDefault();
        const text = event.clipboardData?.getData('text/plain') ?? '';
        document.execCommand('insertText', false, text);
      });
      surface.focus();
      if (at) placeCaret(surface, at.x, at.y);
    }
  }

  get changed(): boolean {
    return this.dirty && this.value() !== this.info.original;
  }

  value(): string {
    if (this.editor && this.inline) {
      return inlineHtml(this.editor.getHTML(), this.editor.getText());
    }
    if (this.editor) {
      return this.editor
        .getHTML()
        .replace(/<p>\s*<\/p>/g, '')
        .trim();
    }
    const text = plainText(this.surface);
    return this.info.type === 'textarea' ? text : text.replace(/\s*\n\s*/g, ' ').trim();
  }

  setBusy(busy: boolean) {
    if (this.editor) this.editor.setEditable(!busy);
    else this.surface.contentEditable = busy ? 'false' : this.editable;
    this.surface.classList.toggle('sailor-edit-busy', busy);
  }

  /** Put the site's element back, which by now shows whatever was saved. */
  close() {
    this.editor?.destroy();
    this.restore();
  }
}
