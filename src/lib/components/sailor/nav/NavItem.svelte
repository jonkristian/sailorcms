<script lang="ts">
  import type { Component } from 'svelte';
  import type { ClassValue } from 'svelte/elements';
  import CountPill from '../CountPill.svelte';

  /**
   * One link in a side menu or filter list: icon, label and an optional count. A `tone`
   * other than muted colours the icon and the count, for things that need someone.
   */
  let {
    href,
    icon: Icon,
    label,
    current = false,
    count,
    tone = 'muted',
    title,
    onclick
  }: {
    href: string;
    icon: Component<{ class?: ClassValue }>;
    label: string;
    current?: boolean;
    count?: number | string;
    tone?: 'muted' | 'alert' | 'warning';
    title?: string;
    onclick?: () => void;
  } = $props();
</script>

<a
  {href}
  {title}
  {onclick}
  aria-current={current ? 'page' : undefined}
  class="hover:bg-muted aria-[current=page]:bg-secondary flex items-center gap-2 rounded-md p-2 text-sm font-medium aria-[current=page]:font-semibold"
>
  <Icon
    class={[
      'size-4 shrink-0',
      tone === 'alert'
        ? 'text-destructive'
        : tone === 'warning'
          ? 'text-warning'
          : 'text-muted-foreground'
    ]}
  />
  <span class="min-w-0 flex-1 truncate">{label}</span>
  {#if count !== undefined}<CountPill {count} {tone} />{/if}
</a>
