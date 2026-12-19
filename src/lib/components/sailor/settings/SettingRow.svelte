<script lang="ts">
  import type { Snippet } from 'svelte';
  import { isCompact } from '../editor/editor-layout.svelte';
  import { inSidePanel } from '../editor/SidePanel.svelte';

  /**
   * One setting: what it is and what it does on the left, its control on the right, or
   * below it when the card is narrow. `id` ties the label to a control with that id.
   */
  let {
    label,
    hint,
    id,
    inline = false,
    children
  }: {
    label: string;
    hint?: string;
    id?: string;
    /** A read-only figure: label and value on one line, the value on the right. */
    inline?: boolean;
    children: Snippet;
  } = $props();

  const plain = inSidePanel();
</script>

{#if inline}
  <div
    class={[
      'flex items-baseline justify-between gap-4',
      plain ? 'py-2' : ['px-4', isCompact() ? 'py-2' : 'py-3']
    ]}
  >
    <span class="text-sm font-semibold">{label}</span>
    <div class="flex min-w-0 flex-col items-end gap-1 text-right">{@render children()}</div>
  </div>
{:else}
  <div
    class={[
      'grid gap-3 @md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] @md:items-start @md:gap-8',
      plain ? 'py-3' : ['px-4', isCompact() ? 'py-3' : 'py-4']
    ]}
  >
    <div class="flex flex-col gap-1">
      {#if id}
        <label for={id} class="text-sm font-semibold">{label}</label>
      {:else}
        <span class="text-sm font-semibold">{label}</span>
      {/if}
      {#if hint}<p class="text-muted-foreground text-hint">{hint}</p>{/if}
    </div>
    <div class="flex min-w-0 flex-col gap-2">{@render children()}</div>
  </div>
{/if}
