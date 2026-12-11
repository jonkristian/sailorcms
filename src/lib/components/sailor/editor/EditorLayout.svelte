<script lang="ts">
  import type { Snippet } from 'svelte';
  import SidePanel from './SidePanel.svelte';

  /**
   * The body of an editor, under its header: an optional panel on the left
   * (wide screens only), the content in one reading column, and the settings
   * in a sticky column on the right, which drops below the content on mobile.
   * The column is centred between panels, and lines up with the header on the
   * left when there are none. `wide` widens the column for power editing; `fill` hands the
   * whole width to the content, which lays itself out (settings pages, with their own panel).
   */
  let {
    wide = false,
    fill = false,
    aside,
    settings,
    settingsHidden = false,
    children
  }: {
    wide?: boolean;
    fill?: boolean;
    /** E.g. the page route or the items list. */
    aside?: Snippet;
    settings?: Snippet;
    /** Keep the settings out of view, e.g. while focusing on blocks. */
    settingsHidden?: boolean;
    children: Snippet;
  } = $props();
</script>

<!-- Fills the rest of the window, so the side panel's line runs to the bottom -->
<div data-editor-layout class="flex flex-1 flex-col gap-6 px-6 md:flex-row xl:gap-10">
  {#if aside}
    <!-- One width whatever it holds, so switching doesn't move the page -->
    <aside class="hidden w-64 shrink-0 xl:block">
      <div
        class="sticky top-(--header-height) flex max-h-[calc(100vh-var(--header-height))] flex-col overflow-y-auto px-1 pt-4 pb-6"
      >
        {@render aside()}
      </div>
    </aside>
  {/if}

  {#if fill}
    <div class="flex min-w-0 flex-1 flex-col">{@render children()}</div>
  {:else}
    <div class={['flex min-w-0 flex-1', (aside || settings) && 'justify-center']}>
      <div
        class={['flex w-full min-w-0 flex-col gap-5 pt-4 pb-10', wide ? 'max-w-6xl' : 'max-w-3xl']}
      >
        {@render children()}
      </div>
    </div>
  {/if}

  {#if settings}
    <SidePanel hidden={settingsHidden}>{@render settings()}</SidePanel>
  {/if}
</div>
