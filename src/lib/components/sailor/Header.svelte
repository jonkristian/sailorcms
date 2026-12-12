<script lang="ts">
  import { onMount, type Component, type Snippet } from 'svelte';
  import { provideShortcuts } from 'sailorcms/core/ui/shortcuts.svelte';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import CountPill from './CountPill.svelte';
  import Plus from '@lucide/svelte/icons/plus';
  import ChevronsUpDown from '@lucide/svelte/icons/chevrons-up-down';
  import ChevronsDownUp from '@lucide/svelte/icons/chevrons-down-up';
  import HeaderActionButton from './HeaderActionButton.svelte';
  import { m } from '$sailor/i18n';
  import { pluralize } from 'sailorcms/utils/ui/text';
  import WaveHeader from './harbour/WaveHeader.svelte';
  import Breadcrumbs from './Breadcrumbs.svelte';
  import HeaderActions from './HeaderActions.svelte';
  import Kbd from './Kbd.svelte';
  import { inDialog, isPower, isTyping } from './editor/editor-layout.svelte';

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
    compact,
    back,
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
    /**
     * One slim row: the title, then the eyebrow beside it. The way back is the sidebar's,
     * except on small screens, and the description is the title's tooltip. Follows power
     * editing unless set.
     */
    compact?: boolean;
    /** The way back, e.g. to the list an item is in; in place of the breadcrumb. */
    back?: { label: string; href: string };
    /** About the page, e.g. its status and language: after the way back, else in place of the breadcrumb. */
    eyebrow?: Snippet;
    /** Below the title and description, e.g. language switches. */
    meta?: Snippet;
    /** Extra actions, before the standard ones. */
    actions?: Snippet;
    /** The page's main actions, last in the row, e.g. its save buttons. */
    primary?: Snippet;
  } = $props();

  const AddIcon = $derived(addIcon);
  const slim = $derived(compact ?? isPower());

  onMount(() =>
    provideShortcuts('header-add', () => ({
      title: m.shortcuts_page(),
      shortcuts:
        showAddButton && addButtonAction
          ? [{ keys: [addKey], label: addLabel ?? m.header_add_button() }]
          : []
    }))
  );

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

{#snippet count()}
  {#if showCountBadge}
    <CountPill
      count={itemCount}
      title={`${itemCount} ${pluralize(itemCount, m.common_item_singular(), m.common_item_plural())}`}
    />
  {/if}
{/snippet}

{#snippet backLink(link: { label: string; href: string })}
  <a href={link.href} class="hover:text-foreground">{link.label}</a>
{/snippet}

{#snippet content()}
  <div class={['flex flex-wrap gap-x-6 gap-y-3', slim ? 'items-center' : 'items-end']}>
    {#if slim}
      <div class="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1">
        <!-- The sidebar is the way back, so it only leads the title on small screens -->
        {#if back}
          <span class="text-muted-foreground text-hint flex items-center gap-2 md:hidden">
            {@render backLink(back)}<span aria-hidden="true">/</span>
          </span>
        {:else if !eyebrow}
          <div class="md:hidden"><Breadcrumbs parentsOnly /></div>
        {/if}
        <div class="flex items-center gap-3">
          <h1 class="text-lg font-bold" title={description || undefined}>{title}</h1>
          {@render count()}
        </div>
        {#if eyebrow}
          <!-- A rule from the title, and body-size text so the two read as one line -->
          <div class="flex items-center gap-4 [&_.text-hint]:text-sm">
            <span class="bg-border h-4 w-px" aria-hidden="true"></span>
            {@render eyebrow()}
          </div>
        {/if}
        {@render meta?.()}
      </div>
    {:else}
      <div class="flex min-w-0 flex-1 flex-col gap-1">
        {#if back || eyebrow}
          <div class="text-muted-foreground text-hint flex flex-wrap items-center gap-x-2 gap-y-1">
            {#if back}{@render backLink(back)}{/if}
            {#if back && eyebrow}<span aria-hidden="true">/</span>{/if}
            {@render eyebrow?.()}
          </div>
        {:else}
          <Breadcrumbs parentsOnly />
        {/if}
        <div class="flex flex-wrap items-center gap-3">
          <h1 class="text-[28px] leading-tight font-extrabold tracking-tight">{title}</h1>
          {@render count()}
        </div>
        {#if description}<p class="text-muted-foreground">{description}</p>{/if}
        {@render meta?.()}
      </div>
    {/if}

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
      <HeaderActions />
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

<!-- The negative margin lets the header span the full main area from inside a page container -->
<WaveHeader
  saveState={submitting ? 'saving' : 'idle'}
  compact={slim}
  class={slim ? 'mx-[calc(50%-50cqw)] mb-4' : 'mx-[calc(50%-50cqw)] mb-6'}
  inner={contained ? 'container mx-auto px-6' : 'px-6'}
>
  {@render content()}
</WaveHeader>
