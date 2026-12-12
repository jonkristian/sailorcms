<script lang="ts">
  import type { Component, Snippet } from 'svelte';

  /**
   * One row of a property sheet (inside a `dl`): an icon and muted label, then the value.
   * Side by side by default, centred on a one-line control; `wide` puts the label above
   * a full-width value. `for` ties the label to a control with that id.
   */
  let {
    icon: Icon,
    label,
    for: htmlFor,
    wide = false,
    missing = false,
    missingTitle,
    children
  }: {
    icon: Component;
    label: string;
    for?: string;
    wide?: boolean;
    /** A required field that's still empty: the label turns red. */
    missing?: boolean;
    missingTitle?: string;
    children: Snippet;
  } = $props();
</script>

{#snippet name()}
  <Icon class="size-4 shrink-0" />
  <span class="truncate">{label}</span>
{/snippet}

<div class={wide ? 'flex flex-col gap-2' : 'grid gap-x-4 gap-y-1 sm:grid-cols-[10rem_1fr]'}>
  <dt
    class={[
      'text-hint flex items-center gap-2',
      !wide && 'sm:min-h-9 sm:self-start',
      missing ? 'text-destructive font-medium' : 'text-muted-foreground'
    ]}
    title={missing ? missingTitle : undefined}
  >
    {#if htmlFor}
      <label for={htmlFor} class="flex min-w-0 items-center gap-2">{@render name()}</label>
    {:else}
      {@render name()}
    {/if}
  </dt>
  <dd class="min-w-0">{@render children()}</dd>
</div>
