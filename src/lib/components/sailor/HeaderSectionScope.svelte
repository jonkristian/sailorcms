<script lang="ts">
  import type { Snippet } from 'svelte';
  import { provideHeaderSection, type HeaderSection } from './header-context.svelte';

  /**
   * Wrap a section's pages so their `Header` and side panel go to `section`, which the
   * layout draws around them. Only the pages see it, not the layout's own header.
   */
  let { section, children }: { section: HeaderSection; children: Snippet } = $props();
  // svelte-ignore state_referenced_locally
  provideHeaderSection(section);
</script>

{@render children()}
