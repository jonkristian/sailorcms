<script lang="ts">
  import type { Snippet } from 'svelte';
  import { setHeaderNested } from './header-context';

  /** Wrap a section's pages so their `Header` renders as a section heading under the layout's own header. */
  let { children }: { children: Snippet } = $props();
  setHeaderNested();
</script>

{@render children()}
