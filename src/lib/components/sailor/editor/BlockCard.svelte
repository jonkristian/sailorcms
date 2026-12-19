<script lang="ts">
  import type { Component, Snippet } from 'svelte';
  import Copy from '@lucide/svelte/icons/copy';
  import GripVertical from '@lucide/svelte/icons/grip-vertical';
  import Group from '@lucide/svelte/icons/group';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { slide } from 'svelte/transition';
  import { quintIn, quintOut } from 'svelte/easing';
  import { m } from '$sailor/i18n';
  import IconAction from './IconAction.svelte';
  import FoldToggle from './FoldToggle.svelte';
  import TagChip from '../TagChip.svelte';

  /**
   * One stop on the page: the item's details or a block. Closed, it's a single row with
   * its number, name and summary. Open, it shows its fields. Its tools show on hover or
   * focus. Drag it by the header. `dense` is the Compact look: tight rows and the
   * block's icon. A block with no fields isn't `foldable`: only the header row. On touch
   * screens the number gives way to a grip (`touchHandle`), the only way to drag there.
   */
  let {
    id,
    index,
    title,
    summary = '',
    icon,
    dense = false,
    open,
    foldable = true,
    active = false,
    onToggle,
    onDuplicate,
    onGroup,
    onRemove,
    dragAttributes = {},
    touchHandle,
    isDragging = false,
    audiences = [],
    settings,
    actions,
    children
  }: {
    /** DOM id, so the card can be scrolled to. */
    id: string;
    /** Position on the page route, counted from 1. */
    index?: number;
    title: string;
    summary?: string;
    /** The block type's icon, shown when `dense`. */
    icon?: Component;
    dense?: boolean;
    open: boolean;
    /** Has fields to open; when false the card is only its header row. */
    foldable?: boolean;
    /** Ringed, e.g. the stop last picked on the page route. */
    active?: boolean;
    onToggle: () => void;
    onDuplicate?: () => void;
    onGroup?: () => void;
    onRemove?: () => void;
    dragAttributes?: Record<string, any>;
    /** Pointer handlers for dragging by touch, spread on the grip. */
    touchHandle?: Record<string, any>;
    isDragging?: boolean;
    /** The audiences the block is shown to, by label; empty for everyone. */
    audiences?: string[];
    /** The block's settings, first among its tools. */
    settings?: Snippet;
    /** More quiet actions in the header while open, after the block's tools. */
    actions?: Snippet;
    children?: Snippet;
  } = $props();
</script>

<!-- Where the number was, on touch screens: a grip to drag by -->
{#snippet grip(width: string)}
  {#if touchHandle}
    <span
      aria-hidden="true"
      class="text-muted-foreground -my-2 hidden h-10 {width} shrink-0 touch-none items-center justify-center pointer-coarse:flex"
      {...touchHandle}
    >
      <GripVertical class="size-4" />
    </span>
  {/if}
{/snippet}

<section
  {id}
  aria-labelledby="{id}-title"
  class={[
    'group/card bg-card flex scroll-mt-28 flex-col [--input-bg:var(--input-on-card)]',
    // The same padding open or closed, so the header stays put as it opens
    dense ? 'rounded-xl px-3 py-2' : 'rounded-xl px-4 py-3',
    active
      ? 'ring-primary ring-2'
      : dense && open
        ? 'ring-primary/60 ring-1'
        : 'ring-border ring-1',
    isDragging && 'opacity-60 shadow-lg'
  ]}
>
  <div class={['flex min-w-0 items-center', dense ? 'gap-2' : 'gap-3']} {...dragAttributes}>
    {#if dense}
      {#if index !== undefined}
        <span
          aria-hidden="true"
          class={[
            'w-5 shrink-0 text-center text-xs font-bold pointer-coarse:hidden',
            open ? 'text-primary-ink' : 'text-muted-foreground'
          ]}
        >
          {index}
        </span>
      {/if}
      {@render grip('w-5')}
      {#if icon}
        {const Icon = $derived(icon)}
        <Icon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
      {/if}
    {:else if index !== undefined}
      <span
        aria-hidden="true"
        class={[
          'flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold tabular-nums pointer-coarse:hidden',
          active
            ? 'border-primary text-primary-ink'
            : 'border-muted-foreground/50 text-muted-foreground'
        ]}
      >
        {index}
      </span>
      {@render grip('w-6')}
    {/if}
    <h2
      id="{id}-title"
      class={['whitespace-nowrap', dense ? 'text-sm font-semibold' : 'font-bold']}
    >
      {#if foldable}
        <button
          type="button"
          onclick={onToggle}
          aria-expanded={open}
          class="hover:text-primary-ink text-left"
        >
          {title}
        </button>
      {:else}
        {title}
      {/if}
    </h2>
    {#each audiences as audience (audience)}
      <TagChip>{audience}</TagChip>
    {/each}
    {#if (!open || !foldable) && summary}
      <p class="text-muted-foreground text-hint min-w-0 truncate">{summary}</p>
    {/if}
    <div class="ml-auto flex shrink-0 items-center">
      <!-- The block's tools fade in on hover or focus (always there on touch), so the
           page stays quiet -->
      <span
        class="flex items-center opacity-0 transition-opacity group-focus-within/card:opacity-100 group-hover/card:opacity-100 has-data-[state=open]:opacity-100 pointer-coarse:opacity-100"
      >
        {@render settings?.()}
        {#if onDuplicate}
          <IconAction icon={Copy} label={m.editor_block_duplicate()} onclick={onDuplicate} />
        {/if}
        {#if onGroup}
          <IconAction icon={Group} label={m.block_group_wrap_block()} onclick={onGroup} />
        {/if}
        {#if onRemove}
          <IconAction icon={Trash2} label={m.editor_block_remove()} onclick={onRemove} />
        {/if}
      </span>
      {#if open && foldable}
        {@render actions?.()}
      {/if}
      {#if foldable}
        <FoldToggle {open} onclick={onToggle} name={title} />
      {/if}
    </div>
  </div>
  {#if open && foldable}
    <div
      class={['flex flex-col', dense ? 'gap-3 pt-3 pb-1' : 'gap-4 pt-4 pb-1']}
      in:slide={{ duration: 300, easing: quintOut }}
      out:slide={{ duration: 200, easing: quintIn }}
    >
      {@render children?.()}
    </div>
  {/if}
</section>
