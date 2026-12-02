<script lang="ts">
  import type { Component, Snippet } from 'svelte';
  import * as Tooltip from 'sailorcms/components/ui/tooltip/index.js';

  /**
   * One square entry in the side rail: a link when `href` is set, otherwise a button.
   * Shows its label as a tooltip; pass `tooltip={false}` when another trigger (a menu)
   * wraps it and spreads its own props in.
   */
  let {
    label,
    icon: Icon,
    href,
    active = false,
    badge,
    tooltip = true,
    children,
    class: className = '',
    ...rest
  }: {
    label: string;
    icon?: Component;
    href?: string;
    active?: boolean;
    /** A count, or `true` for a dot. */
    badge?: number | boolean;
    tooltip?: boolean;
    /** Replaces the icon, e.g. for the avatar. */
    children?: Snippet;
    class?: string;
    [key: string]: unknown;
  } = $props();
</script>

{#snippet button(props: Record<string, unknown>)}
  <svelte:element
    this={href ? 'a' : 'button'}
    {href}
    type={href ? undefined : 'button'}
    aria-label={label}
    aria-current={active && href ? 'page' : undefined}
    {...props}
    {...rest}
    class={[
      'relative flex size-10 shrink-0 items-center justify-center rounded-lg transition-colors',
      active
        ? 'bg-sidebar-primary text-sidebar-primary-foreground'
        : 'text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground data-[state=open]:bg-sidebar-accent',
      className
    ]}
  >
    {#if children}{@render children()}{:else if Icon}<Icon class="size-4" />{/if}
    {#if badge}
      <span
        class={[
          'bg-destructive ring-sidebar absolute top-1 right-1 rounded-full text-[10px] font-bold text-white ring-2',
          typeof badge === 'number' ? 'min-w-4 px-1 text-center leading-4' : 'size-2.5'
        ]}
        aria-hidden="true">{typeof badge === 'number' ? badge : ''}</span
      >
    {/if}
  </svelte:element>
{/snippet}

{#if tooltip}
  <Tooltip.Root>
    <Tooltip.Trigger>
      {#snippet child({ props })}{@render button(props)}{/snippet}
    </Tooltip.Trigger>
    <Tooltip.Content side="right" sideOffset={8}>{label}</Tooltip.Content>
  </Tooltip.Root>
{:else}
  {@render button({})}
{/if}
