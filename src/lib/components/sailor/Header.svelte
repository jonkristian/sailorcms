<script lang="ts">
  import type { Component, Snippet } from 'svelte';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { Badge } from 'sailorcms/components/ui/badge/index.js';
  import Plus from '@lucide/svelte/icons/plus';
  import ChevronsUpDown from '@lucide/svelte/icons/chevrons-up-down';
  import ChevronsDownUp from '@lucide/svelte/icons/chevrons-down-up';
  import HeaderActionButton from './HeaderActionButton.svelte';
  import { m } from '$sailor/i18n';
  import { pluralize } from 'sailorcms/utils/ui/text';
  import WaveHeader from './harbour/WaveHeader.svelte';
  import Breadcrumbs from './Breadcrumbs.svelte';
  import HeaderActions from './HeaderActions.svelte';
  import { isHeaderNested } from './header-context';
  import Kbd from './Kbd.svelte';
  import { inDialog, isTyping } from './editor/editor-layout.svelte';

  /**
   * The page header for every admin screen: the way back, title, count and description,
   * and the page's actions, over the wave line. Waves drift while `submitting`.
   */
  let {
    title = '',
    description = '',
    itemCount = 0,
    showAddButton = false,
    showCountBadge = false,
    addButtonAction = undefined,
    addLabel,
    addIcon = Plus,
    addKey = 'N',
    showExpandCollapseButton = false,
    expandCollapseAction = undefined,
    expanded = false,
    submitting = false,
    contained = true,
    tall = false,
    compact = false,
    eyebrow,
    meta,
    actions,
    primary
  }: {
    title?: string;
    description?: string;
    itemCount?: number;
    showAddButton?: boolean;
    showCountBadge?: boolean;
    addButtonAction?: () => void;
    /** The add button's label, icon and key; "New" with N by default. */
    addLabel?: string;
    addIcon?: Component;
    addKey?: string;
    showExpandCollapseButton?: boolean;
    expandCollapseAction?: (expanded: boolean) => void;
    /** Whether everything is open now, so the button offers to close it. */
    expanded?: boolean;
    submitting?: boolean;
    /** Match a page wrapped in `container mx-auto px-6`; false for full-width pages. */
    contained?: boolean;
    tall?: boolean;
    /** One slim row: the title, then the eyebrow beside it. For power editing. */
    compact?: boolean;
    /** Replaces the breadcrumb line above the title. */
    eyebrow?: Snippet;
    /** Below the title and description, e.g. language switches. */
    meta?: Snippet;
    /** Extra actions, before the standard ones. */
    actions?: Snippet;
    /** The page's main actions, last in the row, e.g. its save buttons. */
    primary?: Snippet;
  } = $props();

  const AddIcon = $derived(addIcon);

  // Inside a section that has its own page header (settings), render as a section heading
  const nested = isHeaderNested();

  // N (or the given key) adds, like the button
  function handleKeys(e: KeyboardEvent) {
    if (!showAddButton || submitting || !addButtonAction) return;
    if (
      e.key.toLowerCase() !== addKey.toLowerCase() ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.shiftKey
    )
      return;
    if (isTyping(e) || inDialog(e)) return;
    e.preventDefault();
    addButtonAction();
  }

  function handleExpandCollapse() {
    expandCollapseAction?.(!expanded);
  }
</script>

{#snippet content()}
  <div class={['flex flex-wrap gap-x-6 gap-y-3', compact ? 'items-center' : 'items-end']}>
    <div
      class={[
        'flex min-w-0 flex-1',
        compact ? 'flex-row flex-wrap items-center gap-x-4 gap-y-1' : 'flex-col gap-1'
      ]}
    >
      <div class={compact ? 'order-2' : undefined}>
        {#if eyebrow}{@render eyebrow()}{:else if !nested}<Breadcrumbs parentsOnly />{/if}
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <svelte:element
          this={nested ? 'h2' : 'h1'}
          class={nested
            ? 'text-xl font-bold'
            : compact
              ? 'text-lg font-bold'
              : 'text-[28px] leading-tight font-extrabold tracking-tight'}>{title}</svelte:element
        >
        {#if showCountBadge}
          <Badge variant="secondary">
            {itemCount}
            {pluralize(itemCount, m.common_item_singular(), m.common_item_plural())}
          </Badge>
        {/if}
      </div>
      {#if description}<p class="text-muted-foreground">{description}</p>{/if}
      {@render meta?.()}
    </div>

    <div class="flex flex-wrap items-center gap-2">
      {@render actions?.()}
      {#if showExpandCollapseButton}
        <!-- The same icon as the editor's open or close all blocks -->
        <HeaderActionButton
          icon={expanded ? ChevronsDownUp : ChevronsUpDown}
          title={expanded ? m.header_collapse_all_aria() : m.header_expand_all_aria()}
          onclick={handleExpandCollapse}
        />
      {/if}
      <!-- Once per page: a nested header's page header already has them -->
      {#if !nested}<HeaderActions />{/if}
      {@render primary?.()}
      {#if showAddButton}
        <Button
          size="lg"
          class="px-4 font-semibold"
          onclick={addButtonAction}
          disabled={submitting}
          aria-keyshortcuts={addKey}
        >
          <AddIcon />{addLabel ?? m.header_add_button()}
          <Kbd
            keys={addKey}
            class="bg-primary-foreground/15 border-primary-foreground/30 text-primary-foreground"
          />
        </Button>
      {/if}
    </div>
  </div>
{/snippet}

<svelte:window onkeydown={handleKeys} />

{#if nested}
  <div class="mb-6">{@render content()}</div>
{:else}
  <!-- The negative margin lets the header span the full main area from inside a page container -->
  <WaveHeader
    saveState={submitting ? 'saving' : 'idle'}
    {tall}
    {compact}
    class={compact ? 'mx-[calc(50%-50cqw)] mb-4' : 'mx-[calc(50%-50cqw)] mb-6'}
    inner={contained ? 'container mx-auto px-6' : 'px-6'}
  >
    {@render content()}
  </WaveHeader>
{/if}
