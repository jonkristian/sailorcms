<script lang="ts">
  import type { Snippet } from 'svelte';

  /**
   * The body of an editor, under its header: an optional panel on the left
   * (wide screens only), the content in one reading column, and the settings
   * in a sticky column on the right, which drops below the content on mobile.
   * `wide` widens the column for power editing.
   */
  let {
    wide = false,
    aside,
    settings,
    settingsHidden = false,
    children
  }: {
    wide?: boolean;
    /** E.g. the page route or the items list. */
    aside?: Snippet;
    settings?: Snippet;
    /** Keep the settings out of view, e.g. while focusing on blocks. */
    settingsHidden?: boolean;
    children: Snippet;
  } = $props();
</script>

<div class="flex flex-col gap-6 px-6 md:flex-row xl:gap-10">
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

  <div class="flex min-w-0 flex-1 justify-center">
    <div
      class={['flex w-full min-w-0 flex-col gap-5 pt-4 pb-10', wide ? 'max-w-6xl' : 'max-w-3xl']}
    >
      {@render children()}
    </div>
  </div>

  {#if settings}
    <div
      class={[
        'bg-background border-t md:sticky md:top-(--header-height) md:h-[calc(100vh-var(--header-height))] md:w-80 md:border-t-0 md:border-l',
        settingsHidden && 'hidden'
      ]}
    >
      <div class="flex flex-col gap-6 overflow-y-auto p-4 md:h-full">{@render settings()}</div>
    </div>
  {/if}
</div>
