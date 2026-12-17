<script lang="ts">
  import type { Snippet } from 'svelte';

  /**
   * A labelled control in a dialog or a stacked form: label, control, then a muted hint.
   * `id` ties the label to the control with that id. For settings cards, see `SettingRow`.
   */
  let {
    label,
    id,
    hint,
    children
  }: { label: string; id?: string; hint?: string; children: Snippet } = $props();
</script>

<div class="flex flex-col gap-2">
  {#if id}
    <label for={id} class="text-muted-foreground text-sm font-medium">{label}</label>
  {:else}
    <span class="text-muted-foreground text-sm font-medium">{label}</span>
  {/if}
  {@render children()}
  {#if hint}<p class="text-muted-foreground text-hint">{hint}</p>{/if}
</div>
