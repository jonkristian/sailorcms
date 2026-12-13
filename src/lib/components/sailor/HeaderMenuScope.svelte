<script lang="ts">
  import type { Snippet } from 'svelte';
  import { setHeaderMenu } from './header-buttons';

  /** Wraps the header's actions in its phone menu, so each renders as a menu item. */
  let { children }: { children: Snippet } = $props();
  setHeaderMenu();
</script>

{@render children()}
