<script lang="ts">
  import type { Component, Snippet } from 'svelte';
  import type { ClassValue } from 'svelte/elements';

  /**
   * A banner over a page or a step: something failed (`danger`) or needs a look
   * (`warning`). `action` sits on the right, e.g. a retry button.
   */
  let {
    tone = 'warning',
    icon: Icon,
    action,
    children
  }: {
    tone?: 'danger' | 'warning';
    icon?: Component<{ class?: ClassValue }>;
    action?: Snippet;
    children: Snippet;
  } = $props();
</script>

<div
  role={tone === 'danger' ? 'alert' : 'status'}
  class={[
    'flex items-start gap-3 rounded-xl border p-4 text-sm',
    tone === 'danger'
      ? 'border-destructive/40 bg-destructive/10'
      : 'border-warning/40 bg-warning/10'
  ]}
>
  {#if Icon}
    <Icon
      class={['mt-0.5 size-4 shrink-0', tone === 'danger' ? 'text-destructive' : 'text-warning']}
    />
  {/if}
  <div class="flex min-w-0 flex-1 flex-col gap-1">{@render children()}</div>
  {#if action}<div class="flex shrink-0 items-center gap-2">{@render action()}</div>{/if}
</div>
