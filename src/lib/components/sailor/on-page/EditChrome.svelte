<!--
  The on-page editor's own controls: the block badge, the image toolbar, the
  formatting toolbar, the panel for fields the page doesn't show, the chooser
  for select, boolean and date fields, and the saved toast. Shown through ShadowUi, so they are the admin's components and
  look the same on any site. EditRuntime decides what shows; this lays it out.
-->
<script lang="ts" module>
  import type { FieldInfo } from './inline-session';
  import type { EditOption } from 'sailorcms/core/edit/edit-ref';

  export type Box = { top: number; left: number; width: number; bottom: number };
  export type Toast = { message: string; error?: boolean; undo?: () => void };
  /** A field of the hovered block that the page doesn't show; `value` unless it's empty. */
  export type Offered = {
    field: string;
    type: FieldInfo['type'];
    label: string;
    multiple?: boolean;
    marks?: string[];
    options?: EditOption[];
    value?: string;
  };
  /** A select, boolean or date field being set, by `box`. */
  export type Choice = {
    box: Box;
    type: 'select' | 'boolean' | 'date';
    label: string;
    value: string;
    options?: EditOption[];
  };
</script>

<script lang="ts">
  import type { ChainedCommands, Editor } from '@tiptap/core';
  import { Button, buttonVariants } from 'sailorcms/components/ui/button/index.js';
  import { Separator } from 'sailorcms/components/ui/separator/index.js';
  import { Calendar } from 'sailorcms/components/ui/calendar/index.js';
  import { parseDate, type DateValue } from '@internationalized/date';
  import * as DropdownMenu from 'sailorcms/components/ui/dropdown-menu/index.js';
  import Bold from '@lucide/svelte/icons/bold';
  import Check from '@lucide/svelte/icons/check';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import GripVertical from '@lucide/svelte/icons/grip-vertical';
  import Heading2 from '@lucide/svelte/icons/heading-2';
  import Heading3 from '@lucide/svelte/icons/heading-3';
  import Italic from '@lucide/svelte/icons/italic';
  import Link from '@lucide/svelte/icons/link';
  import List from '@lucide/svelte/icons/list';
  import PencilLine from '@lucide/svelte/icons/pencil-line';
  import Plus from '@lucide/svelte/icons/plus';
  import Underline from '@lucide/svelte/icons/underline';
  import { m } from '$sailor/i18n';

  type Props = {
    busy: boolean;
    /** The hovered block, with the fields it offers. */
    badge: { box: Box; label: string; offered: Offered[]; admin?: string } | null;
    onoffer: (item: Offered) => void;
    /** The badge's field menu opened or closed: while it's open the badge stays. */
    onmenu: (open: boolean) => void;
    /** One image of several under the pointer. */
    item: Box | null;
    ondrag: (event: PointerEvent) => void;
    onreplace: () => void;
    onremove: () => void;
    oneditall: () => void;
    /** A field the page doesn't show, filled in here; the editing goes in `surface`. */
    panel: { box: Box; label: string } | null;
    onsurface: (surface: HTMLElement) => void;
    /** The field being edited, for the toolbar; `box` is where it is on the page. */
    editing: {
      box: Box | null;
      type: FieldInfo['type'];
      editor: Editor | null;
      /** A one-line field's allowed marks; the toolbar offers only those. */
      marks?: string[];
      tick: number;
    } | null;
    onsave: () => void;
    oncancel: () => void;
    /** A choice being made; picking one saves it. */
    choice: Choice | null;
    onchoose: (value: string) => void;
    toast: Toast | null;
  };

  let {
    busy,
    badge,
    onoffer,
    onmenu,
    item,
    ondrag,
    onreplace,
    onremove,
    oneditall,
    panel,
    onsurface,
    editing,
    onsave,
    oncancel,
    choice,
    onchoose,
    toast
  }: Props = $props();

  const GAP = 8;
  let badgeHeight = $state(0);
  let panelHeight = $state(0);
  let toolbarHeight = $state(0);
  let choiceHeight = $state(0);

  function dateValue(value: string): DateValue | undefined {
    try {
      return value ? parseDate(value) : undefined;
    } catch {
      return undefined;
    }
  }

  const choices = $derived(
    choice?.type === 'boolean'
      ? [
          { label: m.common_yes(), value: 'true' },
          { label: m.common_no(), value: 'false' }
        ]
      : (choice?.options ?? [])
  );

  /**
   * Where a bar goes for what it belongs to: just above it, or just below when
   * there's no room above, so it never covers what's being edited.
   */
  function barTop(box: Box, height: number): number {
    const above = box.top - height - GAP;
    if (above >= GAP) return above;
    return Math.max(Math.min(box.bottom + GAP, innerHeight - height - GAP), GAP);
  }

  const left = (box: Box) => Math.max(box.left, GAP);

  function active(name: string, attrs?: Record<string, unknown>): boolean {
    // The editor's state changes with each transaction, which `tick` counts
    void editing?.tick;
    return editing?.editor?.isActive(name, attrs) ?? false;
  }

  function format(run: (chain: ChainedCommands) => ChainedCommands) {
    const editor = editing?.editor;
    if (editor) run(editor.chain().focus()).run();
  }

  function setLink() {
    const editor = editing?.editor;
    if (!editor) return;
    const url = window.prompt(m.edit_inline_link_prompt(), editor.getAttributes('link').href ?? '');
    if (url === null) return;
    if (url.trim() === '') editor.chain().focus().extendMarkRange('link').unsetLink().run();
    else editor.chain().focus().extendMarkRange('link').setLink({ href: url.trim() }).run();
  }

  const tools = [
    {
      label: () => m.edit_inline_bold(),
      Icon: Bold,
      mark: 'bold',
      run: (c: ChainedCommands) => c.toggleBold()
    },
    {
      label: () => m.edit_inline_italic(),
      Icon: Italic,
      mark: 'italic',
      run: (c: ChainedCommands) => c.toggleItalic()
    },
    {
      label: () => m.edit_inline_underline(),
      Icon: Underline,
      mark: 'underline',
      run: (c: ChainedCommands) => c.toggleUnderline()
    },
    {
      label: () => m.edit_inline_heading({ level: 2 }),
      Icon: Heading2,
      mark: 'heading',
      attrs: { level: 2 },
      run: (c: ChainedCommands) => c.toggleHeading({ level: 2 })
    },
    {
      label: () => m.edit_inline_heading({ level: 3 }),
      Icon: Heading3,
      mark: 'heading',
      attrs: { level: 3 },
      run: (c: ChainedCommands) => c.toggleHeading({ level: 3 })
    },
    {
      label: () => m.edit_inline_list(),
      Icon: List,
      mark: 'bulletList',
      run: (c: ChainedCommands) => c.toggleBulletList()
    }
  ];

  const bar =
    'bg-popover text-popover-foreground fixed z-[10002] flex items-center gap-1 rounded-lg border p-1 shadow-lg';
  const tool =
    buttonVariants({ variant: 'ghost', size: 'icon-sm' }) +
    ' aria-pressed:bg-primary/15 aria-pressed:text-primary-ink';

  // A one-line field gets its own marks only; rich text gets them all and a link
  const shown = $derived(
    editing?.marks ? tools.filter((t) => editing?.marks?.includes(t.mark)) : tools
  );

  // Clicks on the toolbars keep the caret in the field being edited
  const keepFocus = (event: MouseEvent) => event.preventDefault();
</script>

<!-- Formatting for rich text -->
{#snippet formatting()}
  {#if editing?.editor}
    {#each shown as { label, Icon, mark, attrs, run } (mark + (attrs?.level ?? ''))}
      <button
        type="button"
        class={tool}
        title={label()}
        aria-label={label()}
        aria-pressed={active(mark, attrs)}
        onclick={() => format(run)}
      >
        <Icon />
      </button>
    {/each}
    {#if !editing.marks}
      <button
        type="button"
        class={tool}
        title={m.edit_inline_link()}
        aria-label={m.edit_inline_link()}
        aria-pressed={active('link')}
        onclick={setLink}
      >
        <Link />
      </button>
    {/if}
  {/if}
{/snippet}

<!-- The keys hint, Cancel and Save -->
{#snippet actions()}
  {#if editing}
    <span class="text-muted-foreground px-1.5 text-xs whitespace-nowrap">
      {editing.type === 'string' || editing.type === 'text'
        ? m.edit_inline_hint_line()
        : m.edit_inline_hint_multi()}
    </span>
  {/if}
  <Button variant="ghost" size="sm" disabled={busy} onclick={oncancel}>
    {m.edit_inline_cancel()}
  </Button>
  <Button size="sm" disabled={busy || !editing} onclick={onsave}>
    {m.edit_inline_save()}
  </Button>
{/snippet}

{#if badge}
  {const top = $derived(barTop(badge.box, badgeHeight))}
  <div
    bind:offsetHeight={badgeHeight}
    class={[
      bar,
      'py-0.5 pr-0.5 pl-2.5 text-xs',
      // Fills the gap to the block, so the pointer reaches the badge without
      // passing over another block on the way
      'after:absolute after:inset-x-0 after:h-2',
      top > badge.box.top ? 'after:bottom-full' : 'after:top-full'
    ]}
    style:top="{top}px"
    style:left="{left(badge.box)}px"
  >
    <span class="mr-1 font-medium">{badge.label}</span>
    {#if badge.offered.length}
      <!-- The fields the page doesn't show, and the admin, in one menu so the badge stays small -->
      <DropdownMenu.Root onOpenChange={onmenu}>
        <DropdownMenu.Trigger class={buttonVariants({ variant: 'ghost', size: 'xs' })}>
          {m.edit_badge_fields({ count: badge.offered.length })}<ChevronDown />
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          align="start"
          class="z-[10003] w-auto min-w-48"
          preventScroll={false}
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          {#each badge.offered as offer (offer.field)}
            {const empty = $derived(offer.value === undefined)}
            <DropdownMenu.Item
              aria-label={empty ? m.edit_inline_add({ field: offer.label }) : undefined}
              onSelect={() => onoffer(offer)}
            >
              {#if empty}<Plus />{:else}<PencilLine />{/if}
              {offer.label}
            </DropdownMenu.Item>
          {/each}
          {#if badge.admin}
            <DropdownMenu.Separator />
            <DropdownMenu.Item>
              {#snippet child({ props })}
                <a href={badge.admin} data-sveltekit-reload {...props}>
                  <ExternalLink />{m.edit_inline_open_admin()}
                </a>
              {/snippet}
            </DropdownMenu.Item>
          {/if}
        </DropdownMenu.Content>
      </DropdownMenu.Root>
    {:else if badge.admin}
      <Button
        href={badge.admin}
        variant="ghost"
        size="xs"
        class="text-primary-ink"
        data-sveltekit-reload
      >
        {m.edit_inline_open_admin()}<ExternalLink />
      </Button>
    {/if}
  </div>
{/if}

{#if item}
  <div
    class={[bar, 'p-0.5 text-xs']}
    style:top="{Math.max(item.top, GAP) + 6}px"
    style:left="{left(item) + 6}px"
  >
    <Button
      variant="ghost"
      size="icon-xs"
      class="cursor-grab touch-none"
      aria-label={m.edit_item_drag()}
      title={m.edit_item_drag()}
      onpointerdown={ondrag}
    >
      <GripVertical />
    </Button>
    <Button variant="ghost" size="xs" disabled={busy} onclick={onreplace}>
      {m.edit_item_replace()}
    </Button>
    <Button variant="ghost" size="xs" disabled={busy} onclick={onremove}>
      {m.edit_item_remove()}
    </Button>
    <Button variant="ghost" size="xs" disabled={busy} onclick={oneditall}>
      {m.edit_item_all()}
    </Button>
  </div>
{/if}

{#if panel}
  <div
    bind:offsetHeight={panelHeight}
    class={[bar, 'flex-col items-stretch gap-2 p-2']}
    style:top="{barTop(panel.box, panelHeight)}px"
    style:left="{left(panel.box)}px"
    style:width="min({Math.max(panel.box.width, 320)}px, 36rem, calc(100vw - 16px))"
  >
    <!-- The toolbar's controls, in the panel, so the two take one place -->
    <div
      class="flex flex-wrap items-center gap-1"
      role="toolbar"
      tabindex="-1"
      onmousedown={keepFocus}
    >
      <span class="text-muted-foreground mr-auto pl-1 text-xs font-medium">{panel.label}</span>
      {@render formatting()}
    </div>
    <div
      {@attach onsurface}
      class="bg-background focus:ring-ring/50 focus:border-ring max-h-[50vh] min-h-9 cursor-text overflow-auto rounded-md border px-2.5 py-2 text-sm whitespace-pre-wrap outline-none focus:ring-3 [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:text-base [&_h3]:font-semibold [&_ul]:list-disc [&_ul]:pl-5 [&>*:not(:last-child)]:mb-2"
    ></div>
    <div class="flex items-center justify-end gap-1" onmousedown={keepFocus} role="presentation">
      {@render actions()}
    </div>
  </div>
{:else if editing?.box}
  <div
    bind:offsetHeight={toolbarHeight}
    class={[bar, 'max-w-[calc(100vw-16px)] flex-wrap']}
    role="toolbar"
    tabindex="-1"
    style:top="{barTop(editing.box, toolbarHeight)}px"
    style:left="{left(editing.box)}px"
    onmousedown={keepFocus}
  >
    {#if editing.editor}
      {@render formatting()}
      <Separator orientation="vertical" class="mx-0.5 h-5" />
    {/if}
    {@render actions()}
  </div>
{/if}

{#if choice}
  <div
    bind:offsetHeight={choiceHeight}
    class={[bar, 'min-w-48 flex-col items-stretch gap-0.5 p-1']}
    style:top="{barTop(choice.box, choiceHeight)}px"
    style:left="{left(choice.box)}px"
    role="dialog"
    aria-label={choice.label}
  >
    <span class="text-muted-foreground px-2 pt-1 pb-0.5 text-xs font-medium">{choice.label}</span>
    {#if choice.type === 'date'}
      <Calendar
        type="single"
        value={dateValue(choice.value)}
        onValueChange={(next) => next && onchoose(next.toString())}
        captionLayout="dropdown"
        disabled={busy}
      />
      {#if choice.value}
        <Button variant="ghost" size="sm" disabled={busy} onclick={() => onchoose('')}>
          {m.date_field_clear()}
        </Button>
      {/if}
    {:else}
      {#each choices as option (option.value)}
        {const current = $derived(option.value === choice.value)}
        <button
          type="button"
          class={buttonVariants({ variant: 'ghost', size: 'sm' }) + ' justify-start'}
          aria-pressed={current}
          disabled={busy}
          onclick={() => onchoose(option.value)}
        >
          <Check class={current ? '' : 'invisible'} />{option.label}
        </button>
      {/each}
    {/if}
  </div>
{/if}

{#if toast}
  <div
    class={[
      bar,
      'bottom-6 left-1/2 -translate-x-1/2 gap-3 py-1.5 pl-3.5 text-sm',
      toast.undo ? 'pr-1.5' : 'pr-3.5',
      toast.error && 'border-destructive/50 text-destructive'
    ]}
    role="status"
  >
    <span>{toast.message}</span>
    {#if toast.undo}
      <Button variant="outline" size="sm" disabled={busy} onclick={toast.undo}>
        {m.edit_inline_undo()}
      </Button>
    {/if}
  </div>
{/if}
