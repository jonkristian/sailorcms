<script lang="ts">
  import type { Component, Snippet } from 'svelte';

  /**
   * Where a list or section has nothing to show. With a title it's the page's
   * main message, roomy and centred; without, a quiet line in a dashed box.
   * `children` holds the way out, e.g. a create or clear-filters button.
   */
  let {
    icon: Icon,
    title,
    text,
    class: className = '',
    children
  }: {
    icon?: Component<{ class?: string }>;
    title?: string;
    text?: string;
    class?: string;
    children?: Snippet;
  } = $props();
</script>

<div
  class={[
    'text-muted-foreground flex flex-col items-center gap-4 rounded-xl border border-dashed text-center',
    title ? 'px-6 py-12' : 'p-6 text-sm',
    className
  ]}
>
  {#if Icon || title || text}
    <div class="flex max-w-md flex-col items-center gap-2">
      {#if Icon}<Icon class={title ? 'size-8' : 'size-5'} />{/if}
      {#if title}<h3 class="text-foreground text-lg font-semibold">{title}</h3>{/if}
      {#if text}<p>{text}</p>{/if}
    </div>
  {/if}
  {#if children}
    <div class="flex flex-wrap items-center justify-center gap-2">{@render children()}</div>
  {/if}
</div>
