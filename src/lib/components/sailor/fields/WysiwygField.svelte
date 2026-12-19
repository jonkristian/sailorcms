<script lang="ts">
  import './WysiwygField.css';
  import { onMount, onDestroy, untrack } from 'svelte';
  import { browser } from '$app/env';
  import { Editor } from '@tiptap/core';
  import type { Editor as TiptapEditor } from '@tiptap/core';
  import StarterKit from '@tiptap/starter-kit';
  import { Extension } from '@tiptap/core';
  import Link from '@tiptap/extension-link';
  import TextAlign from '@tiptap/extension-text-align';
  import Underline from '@tiptap/extension-underline';
  import { CustomImageExtension } from 'sailorcms/core/editor/extensions/CustomImageExtension';
  import { PlainBulletList } from 'sailorcms/core/editor/extensions/PlainBulletList';
  import { getFiles } from 'sailorcms/remote/files.remote.js';
  import { getFileUrlById } from 'sailorcms/core/files/file';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';
  import * as Tooltip from 'sailorcms/components/ui/tooltip/index.js';
  import TooltipButton from 'sailorcms/components/sailor/TooltipButton.svelte';
  import { Separator } from 'sailorcms/components/ui/separator/index.js';
  import LinkDialog from 'sailorcms/components/sailor/dialogs/LinkDialog.svelte';
  import Bold from '@lucide/svelte/icons/bold';
  import Italic from '@lucide/svelte/icons/italic';
  import UnderlineIcon from '@lucide/svelte/icons/underline';
  import Strikethrough from '@lucide/svelte/icons/strikethrough';
  import List from '@lucide/svelte/icons/list';
  import ListOrdered from '@lucide/svelte/icons/list-ordered';
  import PlainListIcon from '@lucide/svelte/icons/menu';
  import AlignLeft from '@lucide/svelte/icons/align-left';
  import AlignCenter from '@lucide/svelte/icons/align-center';
  import AlignRight from '@lucide/svelte/icons/align-right';
  import LinkIcon from '@lucide/svelte/icons/link';
  import Link2 from '@lucide/svelte/icons/link-2';
  import Heading1 from '@lucide/svelte/icons/heading-1';
  import Heading2 from '@lucide/svelte/icons/heading-2';
  import Heading3 from '@lucide/svelte/icons/heading-3';
  import Heading4 from '@lucide/svelte/icons/heading-4';
  import Heading5 from '@lucide/svelte/icons/heading-5';
  import Heading6 from '@lucide/svelte/icons/heading-6';
  import Code from '@lucide/svelte/icons/code';
  import Quote from '@lucide/svelte/icons/quote';
  import Eye from '@lucide/svelte/icons/eye';
  import Maximize2 from '@lucide/svelte/icons/maximize-2';
  import Minimize2 from '@lucide/svelte/icons/minimize-2';
  import ImageIcon from '@lucide/svelte/icons/image';
  import Pilcrow from '@lucide/svelte/icons/pilcrow';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import Check from '@lucide/svelte/icons/check';
  import type { Component } from 'svelte';
  import * as DropdownMenu from 'sailorcms/components/ui/dropdown-menu/index.js';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { cn } from 'sailorcms/utils/shadcn.js';
  import { formatHTML, cleanFormattedHTML, tiptapJsonToHtml } from 'sailorcms/core/content/content';
  import FilePicker from 'sailorcms/components/sailor/files/file-picker.svelte';
  import { m } from '$sailor/i18n';
  import { getSlashBlocks } from 'sailorcms/components/sailor/editor/slash-blocks';

  type EditorMode = 'minimal' | 'compact' | 'full';

  const {
    value,
    mode = 'full',
    enterKey = 'paragraph',
    placeholder,
    required,
    height,
    maxHeight,
    onChange
  }: {
    value: string | object;
    mode?: EditorMode;
    /**
     * What Enter does. `'paragraph'` (default) starts a new paragraph and
     * Shift+Enter inserts a line break; `'break'` swaps them, for fields whose
     * content is a single block of lines — an address, say — where a paragraph
     * per line is wrong.
     */
    enterKey?: 'paragraph' | 'break';
    placeholder?: string;
    required?: boolean;
    height?: string;
    maxHeight?: string;
    onChange: (value: string | object) => void;
  } = $props();

  const defaultMinHeight = $derived(
    mode === 'minimal' ? '60px' : mode === 'compact' ? '120px' : '200px'
  );
  const computedMinHeight = $derived(height || defaultMinHeight);
  const computedMaxHeight = $derived(maxHeight || 'none');

  let editorState = $state<{ editor: TiptapEditor | null }>({ editor: null });
  const editor = $derived(editorState.editor);

  /**
   * Toolbar state, rebuilt on every transaction.
   *
   * `editorState.editor` holds the same Editor instance for the life of the
   * field, so a `$derived` that returns it never propagates: Svelte compares
   * the result, sees an unchanged object and stops there. Every
   * `editor.isActive(...)` in the markup therefore froze at whatever was true
   * on mount.
   *
   * Bumping a counter and returning fresh closures gives the template
   * something whose identity does change, so active states follow the caret.
   */
  let transactionCount = $state(0);

  // Writing: the field fills the window, the same editor lifted out of the page
  let writing = $state(false);

  /**
   * Moves the field to the end of the page's root (the document's body, or the on-page
   * editor's shadow root) while it fills the window, so no card or container query on the
   * way up can hold it, and puts it back after. Moving keeps the editor and its history.
   * Untracked, and the caret comes back a frame later: focusing is an editor transaction,
   * which bumps the toolbar's state, and that inside the attachment would run it again.
   */
  function lift(active: boolean) {
    return (node: HTMLElement) => untrack(() => (active ? liftNode(node) : undefined));
  }

  function refocus() {
    requestAnimationFrame(() => {
      if (editor && !editor.isDestroyed) editor.commands.focus();
    });
  }

  function liftNode(node: HTMLElement) {
    const home = document.createComment('');
    node.before(home);
    const root = node.getRootNode();
    const target = root instanceof ShadowRoot ? (root.lastElementChild ?? root) : document.body;
    target.appendChild(node);
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    refocus();
    return () => {
      document.documentElement.style.overflow = overflow;
      if (home.isConnected) home.replaceWith(node);
      else node.remove();
      refocus();
    };
  }

  function onWritingKey(event: KeyboardEvent) {
    if (writing && event.key === 'Escape') {
      event.preventDefault();
      writing = false;
    }
  }

  // The text as it stands, for the count under a full editor
  let text = $state('');
  const counts = $derived.by(() => {
    const words = text.split(/\s+/).filter(Boolean).length;
    const number = new Intl.NumberFormat(getUserLocale());
    return {
      words:
        words === 1
          ? m.wysiwyg_count_word()
          : m.wysiwyg_count_words({ count: number.format(words) }),
      characters: m.wysiwyg_count_characters({
        count: number.format(text.replace(/\n/g, '').length)
      }),
      read: m.wysiwyg_count_read({ count: number.format(Math.max(1, Math.round(words / 200))) }),
      any: words > 0
    };
  });

  const isActive = $derived.by(() => {
    void transactionCount;
    const e = editorState.editor;
    return (name: any, attrs?: any) => (e ? e.isActive(name, attrs) : false);
  });

  const activeAttributes = $derived.by(() => {
    void transactionCount;
    const e = editorState.editor;
    return (name: string) => (e ? e.getAttributes(name) : {});
  });
  let element = $state() as HTMLElement;
  let showSource = $state(false);
  let sourceContent = $state('');
  let showLinkDialog = $state(false);
  let currentLinkData = $state(null) as { url: string; text: string; target: string } | null;
  let showImagePicker = $state(false);
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;

  // Sanitize stored HTML: wrap bare text nodes in <p>, drop empty <p>s
  function sanitizeContent(content: string): string {
    if (!content || !content.trim()) return '';
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div>${content}</div>`, 'text/html');
    const container = doc.body.firstChild as HTMLElement;
    if (!container) return `<p>${content}</p>`;

    const result: string[] = [];
    container.childNodes.forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent?.trim();
        if (text) result.push(`<p>${text}</p>`);
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as HTMLElement;
        if (el.tagName === 'P' && !el.textContent?.trim()) return;
        result.push(el.outerHTML);
      }
    });
    return result.join('') || `<p>${content}</p>`;
  }

  function getInitialContent() {
    if (typeof value === 'object') return tiptapJsonToHtml(value);
    if (typeof value === 'string' && value.trim()) return sanitizeContent(value);
    return value;
  }

  /**
   * Swaps Enter and Shift+Enter.
   *
   * Precedence comes from `priority`, not from position in the array: TipTap
   * builds its plugins from `[...extensions].reverse()`, so ordering alone
   * would have let HardBreak's own `Shift-Enter` win and make a new paragraph
   * unreachable.
   */
  const SwapEnter = Extension.create({
    name: 'sailorSwapEnter',
    priority: 1000,
    addKeyboardShortcuts() {
      return {
        Enter: () => {
          // Not inside a list. There, Enter has to keep making the next item:
          // this extension outranks the list keymap, so swapping it would make
          // a second list item unreachable from the keyboard. Returning false
          // hands the key back to the default handler.
          if (this.editor.isActive('listItem')) return false;
          return this.editor.commands.setHardBreak();
        },
        'Shift-Enter': () => {
          if (this.editor.isActive('listItem')) return false;
          return this.editor.commands.splitBlock();
        }
      };
    }
  });

  // In an editor with blocks, `/` on an empty line adds a block below this one
  const slashBlocks = getSlashBlocks();
  const SlashBlocks = Extension.create({
    name: 'sailorSlashBlocks',
    addKeyboardShortcuts() {
      return {
        '/': () => {
          const { selection } = this.editor.state;
          const line = selection.$from.parent;
          if (!selection.empty || !line.isTextblock || line.content.size > 0) return false;
          return slashBlocks?.(element) ?? false;
        }
      };
    }
  });

  function getExtensions() {
    const base = buildExtensions();
    return [
      ...(enterKey === 'break' ? [SwapEnter] : []),
      ...(slashBlocks ? [SlashBlocks] : []),
      ...base
    ];
  }

  function buildExtensions() {
    if (mode === 'minimal') {
      return [
        StarterKit.configure({
          heading: false,
          bulletList: false,
          orderedList: false,
          blockquote: false,
          codeBlock: false,
          code: false,
          horizontalRule: false,
          link: false,
          underline: false
        }),
        Link.configure({
          openOnClick: false,
          HTMLAttributes: { class: 'text-primary-ink underline' }
        }),
        Underline
      ];
    }

    if (mode === 'compact') {
      return [
        StarterKit.configure({
          codeBlock: false,
          horizontalRule: false,
          link: false,
          underline: false,
          // Replaced below, so a list can drop its markers.
          bulletList: false
        }),
        PlainBulletList,
        Link.configure({
          openOnClick: false,
          HTMLAttributes: { class: 'text-primary-ink underline' }
        }),
        Underline
      ];
    }

    // Full
    return [
      StarterKit.configure({ link: false, underline: false, bulletList: false }),
      PlainBulletList,
      Link.configure({
        openOnClick: false,
        HTMLAttributes: { class: 'text-primary-ink underline' }
      }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Underline,
      CustomImageExtension
    ];
  }

  onMount(() => {
    if (!browser) return;

    editorState = {
      editor: new Editor({
        element,
        extensions: getExtensions(),
        content: getInitialContent(),
        editorProps: {
          attributes: {
            class: 'focus:outline-none p-4 prose prose-sm max-w-none'
          }
        },
        onCreate: ({ editor: e }) => {
          text = e.getText();
        },
        onUpdate: ({ editor: e }) => {
          text = e.getText();
          if (showSource) return;
          if (debounceTimer) clearTimeout(debounceTimer);
          debounceTimer = setTimeout(
            () => {
              const htmlContent = e
                .getHTML()
                .replace(/<p>\s*<\/p>/g, '')
                .replace(/<p>\n<\/p>/g, '')
                .trim();
              onChange(htmlContent);
            },
            mode === 'minimal' ? 300 : 500
          );
        },
        onTransaction: () => {
          transactionCount++;
        }
      })
    };
  });

  onDestroy(() => {
    if (debounceTimer) clearTimeout(debounceTimer);
    editor?.destroy();
  });

  // Toolbar actions
  function toggleBold() {
    editor?.chain().focus().toggleBold().run();
  }

  function toggleItalic() {
    editor?.chain().focus().toggleItalic().run();
  }

  function toggleUnderline() {
    editor?.chain().focus().toggleUnderline().run();
  }

  function toggleStrike() {
    editor?.chain().focus().toggleStrike().run();
  }

  function toggleBulletList() {
    if (!editor) return;

    // A plain list is a bulletList with its markers off, so a plain toggle here
    // would leave the list entirely. Restoring the markers is what the button
    // looks like it does.
    if (editor.isActive('bulletList') && editor.getAttributes('bulletList')?.plain === true) {
      editor.chain().focus().updateAttributes('bulletList', { plain: false }).run();
      return;
    }

    editor.chain().focus().toggleBulletList().run();
  }

  /**
   * Toggle a marker-less list, matching how the bullet and numbered buttons
   * behave: off when you are already in one, on otherwise.
   *
   * Creating the list and dropping its markers are two separate `run()` calls,
   * not one chain. Chaining would leave `updateAttributes` looking for a
   * `bulletList` in the same transaction that creates it; two transactions
   * mean the second is applied to a document that certainly has one.
   */
  function togglePlainList() {
    if (!editor) return;

    if (!editor.isActive('bulletList')) {
      editor.chain().focus().toggleBulletList().run();
      editor.chain().focus().updateAttributes('bulletList', { plain: true }).run();
      return;
    }

    if (editor.getAttributes('bulletList')?.plain === true) {
      editor.chain().focus().toggleBulletList().run();
      return;
    }

    editor.chain().focus().updateAttributes('bulletList', { plain: true }).run();
  }

  function toggleOrderedList() {
    editor?.chain().focus().toggleOrderedList().run();
  }

  function setTextAlign(align: 'left' | 'center' | 'right' | 'justify') {
    editor?.chain().focus().setTextAlign(align).run();
  }

  function addLink() {
    // Check if we're editing an existing link
    const linkData = editor?.getAttributes('link');
    const selectedText =
      editor?.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to) || '';

    // If we have link data, we're editing an existing link
    if (linkData?.href) {
      currentLinkData = {
        url: linkData.href,
        text: selectedText,
        target: linkData.target || '_self'
      };
    } else {
      // Creating a new link
      currentLinkData = {
        url: '',
        text: selectedText,
        target: '_self'
      };
    }
    showLinkDialog = true;
  }

  function removeLink() {
    editor?.chain().focus().unsetLink().run();
  }

  function handleLinkSubmit(url: string, text: string, target: string) {
    if (url.trim()) {
      // Check if we're editing an existing link
      const linkData = editor?.getAttributes('link');

      if (linkData?.href) {
        // Editing existing link - replace the current link
        const linkContent = text.trim() || url.trim();
        const targetAttr = target !== '_self' ? ` target="${target}"` : '';
        const relAttr = target === '_blank' ? ' rel="noopener noreferrer"' : '';
        editor
          ?.chain()
          .focus()
          .insertContent(`<a href="${url.trim()}"${targetAttr}${relAttr}>${linkContent}</a>`)
          .run();
      } else {
        // Creating new link
        const linkContent = text.trim() || url.trim();
        const targetAttr = target !== '_self' ? ` target="${target}"` : '';
        const relAttr = target === '_blank' ? ' rel="noopener noreferrer"' : '';
        editor
          ?.chain()
          .focus()
          .insertContent(`<a href="${url.trim()}"${targetAttr}${relAttr}>${linkContent}</a>`)
          .run();
      }
    }
    showLinkDialog = false;
    currentLinkData = null;
  }

  function handleLinkCancel() {
    showLinkDialog = false;
  }

  function setParagraph() {
    editor?.chain().focus().setParagraph().run();
  }

  // Text style, lists and alignment are each one menu in the toolbar, its button showing
  // what's chosen where the cursor is
  type ToolOption = { label: string; icon: Component; active: boolean; run: () => void };

  const headingIcons = [Heading1, Heading2, Heading3, Heading4, Heading5, Heading6];
  const headingLabels = [
    m.wysiwyg_tooltip_h1,
    m.wysiwyg_tooltip_h2,
    m.wysiwyg_tooltip_h3,
    m.wysiwyg_tooltip_h4,
    m.wysiwyg_tooltip_h5,
    m.wysiwyg_tooltip_h6
  ];
  const textStyles = $derived<ToolOption[]>([
    {
      label: m.wysiwyg_paragraph(),
      icon: Pilcrow,
      active: !isActive('heading'),
      run: setParagraph
    },
    ...([1, 2, 3, 4, 5, 6] as const)
      .filter((level) => mode === 'full' || (level >= 2 && level <= 4))
      .map((level) => ({
        label: headingLabels[level - 1](),
        icon: headingIcons[level - 1],
        active: isActive('heading', { level }),
        run: () => editor?.chain().focus().setHeading({ level }).run()
      }))
  ]);

  // The rarer marks, each on or off; inline code only where the block marks are offered
  const moreMarks = $derived<ToolOption[]>([
    {
      label: m.wysiwyg_tooltip_underline(),
      icon: UnderlineIcon,
      active: isActive('underline'),
      run: toggleUnderline
    },
    {
      label: m.wysiwyg_tooltip_strikethrough(),
      icon: Strikethrough,
      active: isActive('strike'),
      run: toggleStrike
    },
    ...(mode !== 'minimal'
      ? [
          {
            label: m.wysiwyg_tooltip_inline_code(),
            icon: Code,
            active: isActive('code'),
            run: toggleCode
          }
        ]
      : [])
  ]);

  // Picking the list you're in takes it away, as the buttons did
  const lists = $derived<ToolOption[]>([
    {
      label: m.wysiwyg_tooltip_plain_list(),
      icon: PlainListIcon,
      active: activeAttributes('bulletList')?.plain === true,
      run: togglePlainList
    },
    {
      label: m.wysiwyg_tooltip_bullet_list(),
      icon: List,
      active: isActive('bulletList') && activeAttributes('bulletList')?.plain !== true,
      run: toggleBulletList
    },
    {
      label: m.wysiwyg_tooltip_numbered_list(),
      icon: ListOrdered,
      active: isActive('orderedList'),
      run: toggleOrderedList
    }
  ]);

  const alignments = $derived<ToolOption[]>(
    (
      [
        ['left', AlignLeft, m.wysiwyg_tooltip_align_left],
        ['center', AlignCenter, m.wysiwyg_tooltip_align_center],
        ['right', AlignRight, m.wysiwyg_tooltip_align_right]
      ] as const
    ).map(([align, icon, label]) => ({
      label: label(),
      icon,
      active: isActive({ textAlign: align }),
      run: () => setTextAlign(align)
    }))
  );

  function toggleSourceView() {
    if (showSource) {
      // Switching from source to rich text
      showSource = false;
      if (editor) {
        try {
          // Clean the formatted HTML first
          const cleanedHTML = cleanFormattedHTML(sourceContent);

          // Use TipTap's setContent command which handles HTML parsing internally
          // This is more reliable than manual JSON parsing
          editor.commands.setContent(cleanedHTML, { emitUpdate: true });

          // Focus the editor to ensure it's properly initialized
          editor.commands.focus();

          // TipTap's onUpdate will handle the onChange callback automatically
          // but we add a small delay to ensure the content is fully processed
          setTimeout(() => {
            if (editor && !showSource) {
              editor.view.updateState(editor.view.state);
            }
          }, 10);
        } catch (error) {
          console.warn('Error setting content from source view:', error);
          // Fallback: try with raw content
          editor.commands.setContent(sourceContent || '', { emitUpdate: true });
        }
      }
    } else {
      // Switching from rich text to source
      showSource = true;
      // Use TipTap's getHTML() which gives us the current editor content as HTML
      const rawHTML = editor?.getHTML() || '';
      sourceContent = formatHTML(rawHTML);
    }
  }

  function updateSourceContent() {
    if (showSource) {
      // When in source view, clean up the formatted HTML and save as HTML string
      try {
        const cleanedHTML = cleanFormattedHTML(sourceContent);
        onChange(cleanedHTML);
      } catch (error) {
        console.warn('Error updating source content:', error);
        // If cleaning fails, save the raw content
        onChange(sourceContent);
      }
    }
  }

  function toggleBlockquote() {
    editor?.chain().focus().toggleBlockquote().run();
  }

  function toggleCode() {
    editor?.chain().focus().toggleCode().run();
  }

  function openImagePicker() {
    showImagePicker = true;
  }

  async function handleImageSelect(selectedValue: string | string[]) {
    if (typeof selectedValue === 'string' && selectedValue) {
      try {
        const result = await getFiles({ ids: [selectedValue], limit: 1 });

        if (result.success && (result as any).files && (result as any).files.length > 0) {
          const file = (result as any).files[0];
          editor
            ?.chain()
            .focus()
            // By id, so the image follows later edits to the file instead
            // of pinning the URL of whichever version was current now.
            .setCustomImage({
              src: getFileUrlById(file.id),
              fileId: file.id,
              alt: file.alt || file.name || '',
              alignment: 'none'
            })
            .run();
        }
      } catch (error) {
        console.error('Error loading image:', error);
      }
    }
    showImagePicker = false;
  }
</script>

<!-- A toolbar menu: its button shows the chosen option's icon (with `showChosen`), else
     `fallback`. `marked` fills the button while an option is on (lists, more marks), not
     for a default (paragraph, left) -->
{#snippet toolMenu(
  label: string,
  options: ToolOption[],
  fallback: Component,
  marked: boolean,
  showChosen = true
)}
  {const chosen = $derived(options.find((option) => option.active))}
  {const Shown = $derived((showChosen && chosen?.icon) || fallback)}
  <DropdownMenu.Root>
    <DropdownMenu.Trigger>
      {#snippet child({ props })}
        <Button
          {...props}
          type="button"
          variant="ghost"
          size="sm"
          class={cn('h-7 gap-0.5 px-1.5', marked && chosen && 'bg-accent')}
          aria-label={label}
          title={label}
        >
          <Shown class="h-3.5 w-3.5" />
          <ChevronDown class="h-3 w-3 opacity-60" />
        </Button>
      {/snippet}
    </DropdownMenu.Trigger>
    <!-- Closing leaves the cursor in the text rather than on this button -->
    <DropdownMenu.Content
      align="start"
      class="w-48"
      onCloseAutoFocus={(e: Event) => e.preventDefault()}
    >
      {#each options as option (option.label)}
        {const Icon = $derived(option.icon)}
        <DropdownMenu.Item onSelect={option.run}>
          <Icon class="h-3.5 w-3.5" />
          <span class="flex-1">{option.label}</span>
          {#if option.active}<Check class="h-3.5 w-3.5" />{/if}
        </DropdownMenu.Item>
      {/each}
    </DropdownMenu.Content>
  </DropdownMenu.Root>
{/snippet}

<Tooltip.Provider delayDuration={200}>
  <div
    class={[
      'flex flex-col gap-2',
      writing && 'bg-background fixed inset-0 z-50 gap-0 overflow-y-auto'
    ]}
    role={writing ? 'dialog' : undefined}
    aria-modal={writing || undefined}
    aria-label={writing ? m.wysiwyg_writing() : undefined}
    onkeydown={onWritingKey}
    {@attach lift(writing)}
  >
    <!-- One frame: the toolbar on the surface the field sits on, the text on the input
         colour like any field; writing, the frame opens to the window and the text sits in
         a reading column -->
    <div
      class={[
        'border-input transition-colors',
        writing
          ? 'flex flex-1 flex-col'
          : 'focus-within:border-ring focus-within:ring-ring/50 rounded-lg border focus-within:ring-3'
      ]}
    >
      <!-- Static toolbar for basic formatting: one row; where it doesn't fit, the formatting
           buttons scroll sideways and the source and writing toggles stay put at the end -->
      <div
        class={[
          'border-input flex items-center gap-1 border-b p-2',
          writing && 'bg-background sticky top-0 z-10 justify-center'
        ]}
      >
        <div
          class={[
            'flex min-w-0 flex-1 [scrollbar-width:none] items-center gap-1 overflow-x-auto [&>*]:shrink-0',
            writing && 'max-w-3xl'
          ]}
        >
          <TooltipButton
            type="button"
            variant="ghost"
            size="sm"
            class={cn('h-7 w-7 p-0', isActive('bold') && 'bg-accent')}
            onclick={toggleBold}
            tooltip={m.wysiwyg_tooltip_bold()}
          >
            <Bold class="h-3.5 w-3.5" />
          </TooltipButton>
          <TooltipButton
            type="button"
            variant="ghost"
            size="sm"
            class={cn('h-7 w-7 p-0', isActive('italic') && 'bg-accent')}
            onclick={toggleItalic}
            tooltip={m.wysiwyg_tooltip_italic()}
          >
            <Italic class="h-3.5 w-3.5" />
          </TooltipButton>
          {@render toolMenu(m.wysiwyg_menu_more(), moreMarks, Ellipsis, true, false)}

          {#if mode !== 'minimal'}
            <Separator orientation="vertical" class="h-5" />

            {@render toolMenu(m.wysiwyg_menu_text(), textStyles, Pilcrow, false)}
            {@render toolMenu(m.wysiwyg_menu_list(), lists, List, true)}

            <Separator orientation="vertical" class="h-5" />

            <TooltipButton
              type="button"
              variant="ghost"
              size="sm"
              class={cn('h-7 w-7 p-0', isActive('blockquote') && 'bg-accent')}
              onclick={toggleBlockquote}
              tooltip={m.wysiwyg_tooltip_blockquote()}
            >
              <Quote class="h-3.5 w-3.5" />
            </TooltipButton>
          {/if}

          {#if mode === 'full'}
            <Separator orientation="vertical" class="h-5" />

            <TooltipButton
              type="button"
              variant="ghost"
              size="sm"
              class="h-7 w-7 p-0"
              onclick={openImagePicker}
              tooltip={m.wysiwyg_tooltip_insert_image()}
            >
              <ImageIcon class="h-3.5 w-3.5" />
            </TooltipButton>

            <Separator orientation="vertical" class="h-5" />

            {@render toolMenu(m.wysiwyg_menu_align(), alignments, AlignLeft, false)}
          {/if}

          <Separator orientation="vertical" class="h-5" />

          <TooltipButton
            type="button"
            variant="ghost"
            size="sm"
            class={cn('h-7 w-7 p-0', isActive('link') && 'bg-accent')}
            onclick={addLink}
            tooltip={m.wysiwyg_tooltip_add_link()}
          >
            <LinkIcon class="h-3.5 w-3.5" />
          </TooltipButton>
          {#if isActive('link')}
            <TooltipButton
              type="button"
              variant="ghost"
              size="sm"
              class="h-7 w-7 p-0"
              onclick={removeLink}
              tooltip={m.wysiwyg_tooltip_remove_link()}
            >
              <Link2 class="h-3.5 w-3.5" />
            </TooltipButton>
          {/if}
        </div>

        <TooltipButton
          type="button"
          variant="ghost"
          size="sm"
          class={cn('h-7 w-7 shrink-0 p-0', showSource && 'bg-accent')}
          onclick={toggleSourceView}
          tooltip={m.wysiwyg_tooltip_source_view()}
        >
          <Eye class="h-3.5 w-3.5" />
        </TooltipButton>
        {#if mode === 'full'}
          <TooltipButton
            type="button"
            variant="ghost"
            size="sm"
            class={cn('h-7 w-7 shrink-0 p-0', writing && 'bg-accent')}
            onclick={() => (writing = !writing)}
            aria-pressed={writing}
            tooltip={writing ? m.wysiwyg_writing_close() : m.wysiwyg_writing()}
          >
            {#if writing}<Minimize2 class="h-3.5 w-3.5" />{:else}<Maximize2
                class="h-3.5 w-3.5"
              />{/if}
          </TooltipButton>
        {/if}
      </div>

      <!-- Editor content area: grows with the text, so the page scrolls, not the field -->
      <div
        class={[
          writing
            ? 'wysiwyg-writing mx-auto w-full max-w-3xl flex-1 py-8'
            : 'bg-input-bg rounded-b-lg',
          maxHeight && !writing && 'overflow-auto'
        ]}
        style="--wysiwyg-min-height: {writing ? '60vh' : computedMinHeight}; max-height: {writing
          ? 'none'
          : computedMaxHeight};"
      >
        {#if showSource}
          <textarea
            bind:value={sourceContent}
            oninput={updateSourceContent}
            class="[field-sizing:content] w-full resize-none border-0 bg-transparent p-4 font-mono text-sm outline-none"
            style="min-height: {computedMinHeight};"
            placeholder={m.wysiwyg_source_placeholder()}></textarea>
        {/if}
        <!-- Hidden rather than unmounted while the source view is open. TipTap
             attaches to this element once, on mount; taking it out of the DOM
             leaves the editor bound to a detached node, and coming back renders
             a fresh empty div that nothing is attached to. -->
        {#if browser}
          <div bind:this={element} class={showSource ? 'hidden' : ''}></div>
        {/if}
      </div>
    </div>

    {#if mode === 'full' && counts.any}
      <p
        class={[
          'text-muted-foreground text-hint flex justify-end gap-2',
          writing && 'bg-background sticky bottom-0 mx-auto w-full max-w-3xl px-4 py-3'
        ]}
      >
        <span>{counts.words}</span><span aria-hidden="true">·</span>
        <span>{counts.characters}</span><span aria-hidden="true">·</span>
        <span>{counts.read}</span>
      </p>
    {/if}

    {#if placeholder && !value}
      <div class="text-muted-foreground text-hint px-4 py-2">
        {placeholder}
      </div>
    {/if}
  </div>
</Tooltip.Provider>

<!-- Link Dialog -->
<LinkDialog
  open={showLinkDialog}
  url={currentLinkData?.url || ''}
  text={currentLinkData?.text || ''}
  target={currentLinkData?.target || '_self'}
  onSubmit={handleLinkSubmit}
  onCancel={handleLinkCancel}
/>

<!-- Image Picker -->
<FilePicker
  value=""
  fileType="image"
  multiple={false}
  open={showImagePicker}
  onSelect={handleImageSelect}
  onOpenChange={(isOpen) => (showImagePicker = isOpen)}
/>
