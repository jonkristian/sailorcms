<script lang="ts">
  import type { Snippet } from 'svelte';
  import SidePanel from '../editor/SidePanel.svelte';

  /**
   * The body of every settings page: what's there in the main column, and `side`, its setup
   * and maintenance, in the panel on the right where the editor keeps its settings.
   */
  let { side, children }: { side?: Snippet; children: Snippet } = $props();
</script>

<div class="flex flex-1 flex-col gap-6 md:flex-row xl:gap-10">
  <div class="flex max-w-6xl min-w-0 flex-1 flex-col gap-8 pt-4 pb-10">{@render children()}</div>
  {#if side}
    <SidePanel>{@render side()}</SidePanel>
  {/if}
</div>
