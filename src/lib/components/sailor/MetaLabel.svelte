<script lang="ts">
  import type { Snippet } from 'svelte';

  /** A small uppercase label over a value or a group of details. */
  let { children }: { children: Snippet } = $props();
</script>

<p class="text-muted-foreground text-xs font-medium tracking-wide uppercase">
  {@render children()}
</p>
