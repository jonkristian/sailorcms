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
  import HeaderDivider from './HeaderDivider.svelte';
  import Kbd from './Kbd.svelte';
  import { inDialog, isPower, isTyping } from './editor/editor-layout.svelte';
  import { headerMainDark } from './header-buttons';
  import HeaderMenuScope from './HeaderMenuScope.svelte';
  import * as DropdownMenu from 'sailorcms/components/ui/dropdown-menu/index.js';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import { MediaQuery } from 'svelte/reactivity';
  import { page } from '$app/state';
  import { headerRevisions } from 'sailorcms/core/ui/header-revisions.svelte';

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
    /** Match a page wrapped in `container mx-auto px-4 sm:px-6`; false for full-width pages. */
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

  // Below md the icon actions fold into one menu
  const phone = new MediaQuery('max-width: 767px', false);
  // Only with something in it: the page's actions, fold, previews or history
  const hasItemActions = $derived(
    !!(page.data.headerActions as unknown[] | undefined)?.length || !!headerRevisions.openHandler
  );
  const hasIconActions = $derived(
    !!actions ||
      showExpandCollapseButton ||
      !!(page.data.headerActions as unknown[] | undefined)?.length ||
      !!headerRevisions.openHandler
  );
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

<!-- The page's icon buttons: a row, or items in the phone menu (see HeaderActionButton) -->
{#snippet iconActions()}
  {@render actions?.()}
  {#if showExpandCollapseButton}
    <!-- The same icon as the editor's open or close all blocks -->
    <HeaderActionButton
      icon={expanded ? ChevronsDownUp : ChevronsUpDown}
      title={expanded ? m.header_collapse_all_aria() : m.header_expand_all_aria()}
      onclick={handleExpandCollapse}
    />
  {/if}
  <!-- The page's own view tools, then the item's: previews and revisions -->
  {#if (actions || showExpandCollapseButton) && hasItemActions}
    <HeaderDivider />
  {/if}
  <HeaderActions />
{/snippet}

{#snippet content()}
  <!-- Standard: on small screens a grid, the actions right of the title and the description
       full width below; from md the text column with the actions at its foot on the right -->
  <div
    class={[
      slim
        ? 'flex flex-wrap items-center gap-x-6 gap-y-3'
        : 'grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 md:flex md:flex-wrap md:items-end md:gap-x-6 md:gap-y-3'
    ]}
  >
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
        <div class="flex min-w-0 items-center gap-3">
          <h1 class="truncate text-lg font-bold" title={description || title || undefined}>
            {title}
          </h1>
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
      <div class="contents md:flex md:min-w-0 md:flex-1 md:flex-col md:gap-1">
        <!-- As in the slim row: the sidebar is the way back, so the parent link or
             breadcrumb only leads the title on small screens, where it's tucked away -->
        {#if back || eyebrow}
          <div
            class={[
              'text-muted-foreground text-hint col-span-2 flex flex-wrap items-center gap-x-2 gap-y-1',
              !eyebrow && 'md:hidden'
            ]}
          >
            {#if back}
              <span class="flex items-center gap-2 md:hidden">
                {@render backLink(back)}
                {#if eyebrow}<span aria-hidden="true">/</span>{/if}
              </span>
            {/if}
            {@render eyebrow?.()}
          </div>
        {:else}
          <div class="col-span-2 md:hidden"><Breadcrumbs parentsOnly /></div>
        {/if}
        <!-- One line: a long title ends in an ellipsis (the whole of it is the tooltip),
             the count stays in view after it -->
        <div
          class="col-start-1 row-start-2 flex min-w-0 items-center gap-3 self-center md:self-auto"
        >
          <h1
            class="truncate text-[22px] leading-tight font-extrabold tracking-tight sm:text-[28px]"
            title={title || undefined}
          >
            {title}
          </h1>
          {#if showCountBadge}<span class="flex shrink-0">{@render count()}</span>{/if}
        </div>
        {#if description}<p class="text-muted-foreground col-span-2">{description}</p>{/if}
        {#if meta}<div class="col-span-2">{@render meta()}</div>{/if}
      </div>
    {/if}

    <div
      class={[
        'flex flex-wrap items-center gap-2',
        !slim && 'col-start-2 row-start-2 justify-end self-center md:justify-start md:self-auto'
      ]}
    >
      <!-- On phones the icon actions fold into one menu, beside the main buttons -->
      {#if phone.current && hasIconActions}
        <DropdownMenu.Root>
          <DropdownMenu.Trigger>
            {#snippet child({ props })}
              <Button
                {...props}
                variant="ghost"
                size="icon"
                aria-label={m.header_more_actions()}
                title={m.header_more_actions()}
              >
                <Ellipsis />
              </Button>
            {/snippet}
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="end" class="w-60">
            <HeaderMenuScope>{@render iconActions()}</HeaderMenuScope>
          </DropdownMenu.Content>
        </DropdownMenu.Root>
      {:else}
        {@render iconActions()}
      {/if}
      {@render primary?.()}
      {#if showAddButton}
        <!-- Just the + on phones, where the label and key would crowd the title -->
        <Button
          size="lg"
          class={['px-4 font-semibold max-sm:w-9 max-sm:px-0', headerMainDark]}
          onclick={addButtonAction}
          disabled={submitting}
          aria-keyshortcuts={addKey}
        >
          <AddIcon /><span class="max-sm:sr-only">{addLabel ?? m.header_add_button()}</span>
          <Kbd
            keys={addKey}
            class="bg-primary-foreground/15 border-primary-foreground/30 text-primary-foreground max-sm:hidden"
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
  inner={contained ? 'container mx-auto px-4 sm:px-6' : 'px-4 sm:px-6'}
>
  {@render content()}
</WaveHeader>
