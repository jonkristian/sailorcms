<script lang="ts">
  import type { Component, Snippet } from 'svelte';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import Copy from '@lucide/svelte/icons/copy';
  import Group from '@lucide/svelte/icons/group';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { slide } from 'svelte/transition';
  import { quintIn, quintOut } from 'svelte/easing';
  import { m } from '$sailor/i18n';
  import IconAction from './IconAction.svelte';
  import FoldToggle from './FoldToggle.svelte';

  /**
   * One stop on the page: the item's details or a block. Closed, it's a single row with
   * its number, name and summary. Open, it shows its fields and quiet actions. Drag it
   * by the header. `dense` is the power-editing look: tight rows and the block's icon.
   */
  let {
    id,
    index,
    title,
    summary = '',
    icon,
    dense = false,
    open,
    active = false,
    onToggle,
    onMove,
    canMoveUp = false,
    canMoveDown = false,
    onDuplicate,
    onGroup,
    onRemove,
    dragAttributes = {},
    isDragging = false,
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
    /** Ringed, e.g. the stop last picked on the page route. */
    active?: boolean;
    onToggle: () => void;
    onMove?: (dir: 1 | -1) => void;
    canMoveUp?: boolean;
    canMoveDown?: boolean;
    onDuplicate?: () => void;
    onGroup?: () => void;
    onRemove?: () => void;
    dragAttributes?: Record<string, any>;
    isDragging?: boolean;
    /** More quiet actions in the header while open, after the block's tools. */
    actions?: Snippet;
    children?: Snippet;
  } = $props();
</script>

<section
  {id}
  aria-labelledby="{id}-title"
  class={[
    'group/card bg-card flex scroll-mt-28 flex-col',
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
            'w-5 shrink-0 text-center text-xs font-bold',
            open ? 'text-primary' : 'text-muted-foreground'
          ]}
        >
          {index}
        </span>
      {/if}
      {#if icon}
        {@const Icon = icon}
        <Icon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
      {/if}
    {:else if index !== undefined}
      <span
        aria-hidden="true"
        class={[
          'flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold',
          open ? 'bg-primary text-primary-foreground' : 'border-foreground border-2'
        ]}
      >
        {index}
      </span>
    {/if}
    <h2
      id="{id}-title"
      class={['whitespace-nowrap', dense ? 'text-sm font-semibold' : 'font-bold']}
    >
      <button
        type="button"
        onclick={onToggle}
        aria-expanded={open}
        class="hover:text-primary text-left"
      >
        {title}
      </button>
    </h2>
    {#if !open && summary}
      <p class="text-muted-foreground text-hint min-w-0 truncate">{summary}</p>
    {/if}
    <div class="ml-auto flex shrink-0 items-center">
      <!-- The block's tools; on a closed card they fade in on hover or focus (always
           there on touch), so the list stays quiet -->
      <span
        class={[
          'flex items-center',
          !open &&
            'opacity-0 transition-opacity group-focus-within/card:opacity-100 group-hover/card:opacity-100 pointer-coarse:opacity-100'
        ]}
      >
        {#if onMove}
          <IconAction
            icon={ArrowUp}
            label={m.editor_block_move_up()}
            onclick={() => onMove(-1)}
            disabled={!canMoveUp}
          />
          <IconAction
            icon={ArrowDown}
            label={m.editor_block_move_down()}
            onclick={() => onMove(1)}
            disabled={!canMoveDown}
          />
        {/if}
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
      {#if open}
        {@render actions?.()}
      {/if}
      <FoldToggle {open} onclick={onToggle} name={title} />
    </div>
  </div>
  {#if open}
    <div
      class={['flex flex-col', dense ? 'gap-3 pt-3 pb-1' : 'gap-4 pt-4 pb-1']}
      in:slide={{ duration: 300, easing: quintOut }}
      out:slide={{ duration: 200, easing: quintIn }}
    >
      {@render children?.()}
    </div>
  {/if}
</section>
