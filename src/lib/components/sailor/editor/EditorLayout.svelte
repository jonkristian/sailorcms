<script lang="ts">
  import type { Snippet } from 'svelte';
  import SidePanel from './SidePanel.svelte';

  /**
   * The body of an editor, under its header: an optional panel on the left
   * (wide screens only), the content, and the settings in a sticky column on the
   * right, which drops below the content on mobile. The content takes the space
   * between the panels, up to a cap so lines don't run on across a wide screen; it's
   * centred when there's more room, and lines up with the header on the left when there
   * are no panels. `fill` hands the whole width to the content, which lays itself out
   * (settings pages, with their own panel).
   */
  let {
    fill = false,
    aside,
    settings,
    children
  }: {
    fill?: boolean;
    /** E.g. the page route or the items list. */
    aside?: Snippet;
    settings?: Snippet;
    children: Snippet;
  } = $props();
</script>

<!-- Fills the rest of the window, so the side panel's line runs to the bottom -->
<div data-editor-layout class="flex flex-1 flex-col gap-6 px-4 sm:px-6 lg:flex-row xl:gap-8">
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
      <div class="flex w-full max-w-6xl min-w-0 flex-col gap-6 pt-4 pb-12">
        {@render children()}
      </div>
    </div>
  {/if}

  {#if settings}
    <SidePanel>{@render settings()}</SidePanel>
  {/if}
</div>
