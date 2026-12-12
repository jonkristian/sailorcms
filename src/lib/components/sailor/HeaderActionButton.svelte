<script lang="ts">
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import type { Component } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  /**
   * An icon button among the page header's actions; with `href` it opens the address in a
   * new tab. Other attributes, e.g. a popover trigger's, pass through to the button.
   */
  let {
    icon: IconComponent,
    title,
    href = undefined,
    pressed = undefined,
    ...rest
  }: Omit<HTMLButtonAttributes, 'title'> & {
    icon: Component;
    title: string;
    href?: string;
    /** Makes the button an on/off toggle. */
    pressed?: boolean;
  } = $props();
</script>

{#if href}
  <Button
    variant="ghost"
    size="icon"
    {href}
    target="_blank"
    rel="noopener noreferrer"
    {title}
    aria-label={title}
  >
    <IconComponent />
  </Button>
{:else}
  <Button
    variant="ghost"
    size="icon"
    {...rest}
    {title}
    aria-label={title}
    aria-pressed={pressed}
    class={pressed && 'bg-secondary text-primary'}
  >
    <IconComponent />
  </Button>
{/if}
