<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import type { Component, Snippet } from 'svelte';
  import { m } from '$sailor/i18n';
  import FloatingBar from '../FloatingBar.svelte';
  import { barButton } from '../floating-bar';

  /**
   * A list's toolbar (its search and filters) and, while rows are selected, a bar floating
   * at the bottom of the screen with what can be done to them.
   */
  let {
    selectedCount = 0,
    totalCount = 0,
    labels = { singular: 'item', plural: 'items' },
    actions = [],
    onClear,
    onSelectAll,
    filters,
    children,
    extraActions
  }: {
    selectedCount: number;
    totalCount: number;
    labels?: { singular: string; plural: string };
    actions?: Array<{
      label: string;
      icon?: Component;
      variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link';
      onClick: () => void;
    }>;
    /** Clear the selection, from the bar's close button. */
    onClear?: () => void;
    /** Select every row, offered while only some are; for lists without a header checkbox. */
    onSelectAll?: () => void;
    filters?: Snippet;
    children?: Snippet;
    /** More controls for the selection, before the actions. */
    extraActions?: Snippet;
  } = $props();

  const toolbar = $derived(filters ?? children);
</script>

{#if toolbar}
  <div class="flex flex-wrap items-center gap-2">{@render toolbar()}</div>
{/if}

{#if selectedCount > 0}
  <FloatingBar
    label={m.bulk_selection_count({
      selected: selectedCount,
      total: totalCount,
      items: totalCount === 1 ? labels.singular : labels.plural
    })}
  >
    <span class="pr-3 text-sm font-semibold whitespace-nowrap" aria-live="polite">
      {m.bulk_selected({ count: selectedCount })}
    </span>
    {#if onSelectAll && selectedCount < totalCount}
      <button type="button" class={barButton()} onclick={onSelectAll}>
        {m.bulk_select_all({ count: totalCount })}
      </button>
    {/if}
    {@render extraActions?.()}
    {#each actions as action (action.label)}
      <button
        type="button"
        class={barButton(action.variant === 'destructive' ? 'danger' : 'plain')}
        onclick={action.onClick}
      >
        {#if action.icon}<action.icon />{/if}{action.label}
      </button>
    {/each}
    {#if onClear}
      <button
        type="button"
        class="hover:bg-sidebar-accent ml-1 flex size-8 items-center justify-center rounded-md"
        aria-label={m.bulk_clear()}
        onclick={onClear}
      >
        <X class="size-4" />
      </button>
    {/if}
  </FloatingBar>
{/if}
