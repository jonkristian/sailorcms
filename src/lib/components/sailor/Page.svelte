<script lang="ts">
  import type { Snippet } from 'svelte';

  /**
   * An admin page that isn't an editor: the page's width and padding in one place. `narrow`
   * keeps a form to one readable column under a full-width `header`.
   */
  let {
    narrow = false,
    header,
    children
  }: { narrow?: boolean; header?: Snippet; children: Snippet } = $props();
</script>

<div class="container mx-auto flex flex-col gap-4 px-4 pb-8 sm:px-6">
  {@render header?.()}
  {#if narrow}
    <div class="flex w-full max-w-3xl flex-col gap-8">{@render children()}</div>
  {:else}
    {@render children()}
  {/if}
</div>
