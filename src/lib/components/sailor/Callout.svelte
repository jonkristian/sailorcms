<script lang="ts">
  import type { Component, Snippet } from 'svelte';
  import type { ClassValue } from 'svelte/elements';

  /**
   * A banner over a page or a step: something failed (`danger`) or needs a look
   * (`warning`), or is worth knowing (`note`). `action` sits on the right.
   */
  let {
    tone = 'warning',
    icon: Icon,
    action,
    children
  }: {
    tone?: 'danger' | 'warning' | 'note';
    icon?: Component<{ class?: ClassValue }>;
    action?: Snippet;
    children: Snippet;
  } = $props();
</script>

<div
  role={tone === 'danger' ? 'alert' : 'status'}
  class={[
    'flex items-start gap-3 rounded-xl border p-4 text-sm',
    tone === 'danger' && 'border-destructive/40 bg-destructive/10',
    tone === 'warning' && 'border-warning/40 bg-warning/10',
    tone === 'note' && 'border-primary/30 bg-primary/5'
  ]}
>
  {#if Icon}
    <Icon
      class={[
        'size-4 shrink-0',
        action ? 'mt-1.5' : 'mt-0.5',
        tone === 'danger' && 'text-destructive',
        tone === 'warning' && 'text-warning',
        tone === 'note' && 'text-primary-ink'
      ]}
    />
  {/if}
  <div class={['flex min-w-0 flex-1 flex-col gap-1', action && 'min-h-7 justify-center']}>
    {@render children()}
  </div>
  {#if action}<div class="flex shrink-0 items-center gap-2">{@render action()}</div>{/if}
</div>
