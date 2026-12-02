<script lang="ts">
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import type { Component } from 'svelte';

  let {
    icon: IconComponent,
    title,
    onclick = undefined,
    href = undefined,
    pressed = undefined
  }: {
    icon: Component;
    title: string;
    onclick?: () => void;
    href?: string;
    /** Makes the button an on/off toggle. */
    pressed?: boolean;
  } = $props();
</script>

{#if href}
  <a
    {href}
    target="_blank"
    rel="noopener noreferrer"
    {title}
    class="hover:bg-muted inline-flex h-8 w-8 items-center justify-center rounded-md text-sm font-medium transition-colors"
  >
    <IconComponent class="h-4 w-4"></IconComponent>
  </a>
{:else}
  <Button
    variant="ghost"
    size="icon"
    {onclick}
    {title}
    aria-label={title}
    aria-pressed={pressed}
    class={['hover:bg-muted h-8 w-8', pressed && 'bg-secondary text-primary']}
  >
    <IconComponent class="h-4 w-4"></IconComponent>
  </Button>
{/if}
