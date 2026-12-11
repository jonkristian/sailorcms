<script lang="ts">
  import type { Component } from 'svelte';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import CountPill from './CountPill.svelte';

  /**
   * One row of a `LinkList`: an optional icon, the label with an optional line under it,
   * then a muted `meta` text or a `count`, and a chevron.
   */
  let {
    href,
    label,
    description,
    icon: Icon,
    meta,
    count
  }: {
    href: string;
    label: string;
    description?: string;
    icon?: Component;
    meta?: string;
    count?: number;
  } = $props();
</script>

<a {href} class="hover:bg-muted/40 flex items-center gap-3 px-4 py-3 transition-colors">
  {#if Icon}<Icon class="text-muted-foreground size-4 shrink-0" />{/if}
  <span class="flex min-w-0 flex-1 flex-col">
    <span class="truncate text-sm font-medium">{label}</span>
    {#if description}
      <span class="text-muted-foreground text-hint truncate">{description}</span>
    {/if}
  </span>
  {#if meta}<span class="text-muted-foreground text-hint max-w-1/2 truncate">{meta}</span>{/if}
  {#if count !== undefined}<CountPill {count} />{/if}
  <ChevronRight class="text-muted-foreground size-4 shrink-0" />
</a>
