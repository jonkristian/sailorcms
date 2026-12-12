<script lang="ts">
  import type { Component, Snippet } from 'svelte';

  /**
   * One row of a property sheet (inside `PropertySheet`'s grid): an icon and muted label,
   * then the value. Side by side by default, on the sheet's shared columns, so every value
   * starts where the longest label ends; `wide` puts the label above a full-width value.
   * `for` ties the label to a control with that id.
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

<div
  class={[
    'col-span-full',
    wide ? 'flex flex-col gap-2' : 'grid grid-cols-subgrid gap-y-1 @lg/sheet:gap-y-0'
  ]}
>
  <dt
    class={[
      'text-hint flex min-w-0 items-center gap-2',
      !wide && '@lg/sheet:min-h-9 @lg/sheet:self-start',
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
