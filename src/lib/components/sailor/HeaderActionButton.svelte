<script lang="ts">
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import * as DropdownMenu from 'sailorcms/components/ui/dropdown-menu/index.js';
  import Check from '@lucide/svelte/icons/check';
  import type { Component } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import { inHeaderMenu } from './header-buttons';

  /**
   * An icon button among the page header's actions; with `href` it opens the address in a
   * new tab. Other attributes, e.g. a popover trigger's, pass through to the button. In the
   * header's phone menu it's a menu item instead, the title written out.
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

  const inMenu = inHeaderMenu();
</script>

{#if inMenu}
  {#if href}
    <DropdownMenu.Item>
      {#snippet child({ props })}
        <a {...props} {href} target="_blank" rel="noopener noreferrer">
          <IconComponent />{title}
        </a>
      {/snippet}
    </DropdownMenu.Item>
  {:else}
    <DropdownMenu.Item
      onSelect={(e: Event) => (rest.onclick as ((e: Event) => void) | undefined)?.(e)}
      disabled={rest.disabled ?? undefined}
    >
      <IconComponent />
      <span class="flex-1">{title}</span>
      {#if pressed}<Check />{/if}
    </DropdownMenu.Item>
  {/if}
{:else if href}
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
    {...rest as Record<string, any>}
    {title}
    aria-label={title}
    aria-pressed={pressed}
    class={pressed ? 'bg-secondary text-primary-ink' : undefined}
  >
    <IconComponent />
  </Button>
{/if}
