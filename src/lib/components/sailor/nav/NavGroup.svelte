<script lang="ts">
  import type { Snippet } from 'svelte';

  /** A titled group of `NavItem`s in a side menu or filter list. */
  let { title, children }: { title?: string; children: Snippet } = $props();
</script>

<div class="flex flex-col">
  {#if title}
    <h2 class="text-muted-foreground text-hint px-2 pb-1 font-semibold">{title}</h2>
  {/if}
  {@render children()}
</div>
