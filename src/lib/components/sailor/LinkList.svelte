<script lang="ts">
  import type { Snippet } from 'svelte';
  import Card from './Card.svelte';

  /** A card of `LinkRow`s, one line between each. */
  let { children }: { children: Snippet } = $props();
</script>

<Card divided class="overflow-hidden">{@render children()}</Card>
