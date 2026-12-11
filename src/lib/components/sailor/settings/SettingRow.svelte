<script lang="ts">
  import type { Snippet } from 'svelte';
  import { isPower } from '../editor/editor-layout.svelte';
  import { inSidePanel } from '../editor/SidePanel.svelte';

  /**
   * One setting: what it is and what it does on the left, its control on the right, or
   * below it when the card is narrow. `id` ties the label to a control with that id.
   */
  let {
    label,
    hint,
    id,
    children
  }: { label: string; hint?: string; id?: string; children: Snippet } = $props();

  const plain = inSidePanel();
</script>

<div
  class={[
    'grid gap-3 @md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] @md:items-start @md:gap-8',
    plain ? 'py-3' : ['px-5', isPower() ? 'py-3' : 'py-5']
  ]}
>
  <div class="flex flex-col gap-0.5">
    {#if id}
      <label for={id} class="text-sm font-semibold">{label}</label>
    {:else}
      <span class="text-sm font-semibold">{label}</span>
    {/if}
    {#if hint}<p class="text-muted-foreground text-[13px]">{hint}</p>{/if}
  </div>
  <div class="flex min-w-0 flex-col gap-2">{@render children()}</div>
</div>
