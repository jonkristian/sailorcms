<!--
  A one-line text field with a few marks (`marks` on a `string` or `text`
  field): looks like the text input, with a button per allowed mark, and
  Ctrl+B / Ctrl+I / Ctrl+U as shortcuts.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { Editor } from '@tiptap/core';
  import Bold from '@lucide/svelte/icons/bold';
  import Italic from '@lucide/svelte/icons/italic';
  import Underline from '@lucide/svelte/icons/underline';
  import { buttonVariants } from 'sailorcms/components/ui/button/index.js';
  import {
    inlineExtensions,
    inlineHtml,
    inlineMarks,
    type InlineMark
  } from 'sailorcms/core/editor/inline';
  import { m } from '$sailor/i18n';

  type Props = {
    value: string;
    marks: string[];
    placeholder?: string;
    onChange: (value: string) => void;
    id?: string;
    /** Id of a description to announce with the field. */
    describedBy?: string;
  };

  let { value, marks, placeholder, onChange, id, describedBy }: Props = $props();

  let element = $state<HTMLElement>();
  let editor = $state<Editor | null>(null);
  // Bumped on each transaction so the buttons follow the caret
  let tick = $state(0);
  let empty = $state(true);
  let last = '';

  const allowed = $derived(inlineMarks(marks));

  const buttons: Record<InlineMark, { label: () => string; Icon: typeof Bold }> = {
    bold: { label: () => m.edit_inline_bold(), Icon: Bold },
    italic: { label: () => m.edit_inline_italic(), Icon: Italic },
    underline: { label: () => m.edit_inline_underline(), Icon: Underline }
  };

  function active(mark: InlineMark): boolean {
    void tick;
    return editor?.isActive(mark) ?? false;
  }

  function toggle(mark: InlineMark) {
    editor?.chain().focus().toggleMark(mark).run();
  }

  onMount(() => {
    if (!element) return;
    last = value ?? '';
    const instance = new Editor({
      element: { mount: element },
      extensions: inlineExtensions(allowed),
      content: last,
      editorProps: {
        attributes: {
          role: 'textbox',
          'aria-multiline': 'false',
          ...(id && { id }),
          ...(describedBy && { 'aria-describedby': describedBy }),
          class: 'outline-none whitespace-nowrap overflow-x-auto',
          // The rich text editor's stylesheet pads every editor in the admin
          style: 'padding: 0; min-height: 0'
        }
      },
      onTransaction: ({ editor: e }) => {
        tick++;
        empty = e.isEmpty;
      },
      onUpdate: ({ editor: e }) => {
        last = inlineHtml(e.getHTML(), e.getText());
        onChange(last);
      }
    });
    editor = instance;
    empty = instance.isEmpty;
    return () => instance.destroy();
  });

  // A value set from outside (a translation loaded, a revision restored) replaces the text
  $effect(() => {
    const next = value ?? '';
    if (editor && next !== last) {
      last = next;
      editor.commands.setContent(next, { emitUpdate: false });
    }
  });
</script>

<div
  class="bg-input-bg border-input focus-within:border-ring focus-within:ring-ring/50 flex h-9 w-full min-w-0 items-center gap-1 rounded-lg border py-1 pr-1 pl-3 text-base transition-colors focus-within:ring-3 md:text-sm"
>
  <div class="relative min-w-0 flex-1">
    {#if empty && placeholder}
      <span class="text-muted-foreground pointer-events-none absolute inset-0 truncate">
        {placeholder}
      </span>
    {/if}
    <div bind:this={element}></div>
  </div>
  {#each allowed as mark (mark)}
    {const { label, Icon } = $derived(buttons[mark])}
    <button
      type="button"
      class={buttonVariants({ variant: 'ghost', size: 'icon-xs' }) +
        ' aria-pressed:bg-primary/15 aria-pressed:text-primary-ink'}
      title={label()}
      aria-label={label()}
      aria-pressed={active(mark)}
      onmousedown={(event) => event.preventDefault()}
      onclick={() => toggle(mark)}
    >
      <Icon />
    </button>
  {/each}
</div>
