<script lang="ts">
  import type { Component } from 'svelte';
  import type { ClassValue } from 'svelte/elements';

  /**
   * A dashed box to add or upload something. `row` is a full-width bar, `stack` puts the
   * icon over the label (and a `hint` under it), `square` is a tile with just the icon.
   * Height comes from `class` where the box should match what it sits among.
   */
  let {
    icon: Icon,
    label,
    hint,
    layout = 'row',
    onclick,
    class: className
  }: {
    icon: Component<{ class?: ClassValue }>;
    label: string;
    hint?: string;
    layout?: 'row' | 'stack' | 'square';
    onclick: () => void;
    class?: ClassValue;
  } = $props();
</script>

<button
  type="button"
  {onclick}
  aria-label={layout === 'square' ? label : undefined}
  title={layout === 'square' ? label : undefined}
  class={[
    'border-input text-muted-foreground hover:border-primary hover:text-primary-ink flex items-center justify-center gap-2 rounded-lg border border-dashed transition-colors',
    layout === 'row' && 'w-full px-4 py-3 text-sm font-semibold',
    layout === 'stack' && 'text-hint w-full flex-col p-4',
    layout === 'square' && 'aspect-square',
    className
  ]}
>
  <Icon class={layout === 'row' ? 'size-4' : 'size-6'} />
  {#if layout === 'stack'}
    <span class={hint && 'text-foreground font-semibold'}>{label}</span>
    {#if hint}<span>{hint}</span>{/if}
  {:else if layout === 'row'}
    {label}
  {/if}
</button>
