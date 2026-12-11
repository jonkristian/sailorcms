<script lang="ts">
  import type { Snippet } from 'svelte';

  /** A titled block on the dashboard, with optional controls on the right of the title. */
  let {
    title,
    hint,
    aside,
    children
  }: { title: string; hint?: string; aside?: Snippet; children: Snippet } = $props();

  const id = $props.id();
</script>

<section class="flex flex-col gap-3" aria-labelledby={id}>
  <div class="flex items-center gap-3">
    <h2 {id} class="text-lg font-bold">{title}</h2>
    {#if hint}<span class="text-muted-foreground text-hint">{hint}</span>{/if}
    {#if aside}<div class="ml-auto flex items-center gap-2">{@render aside()}</div>{/if}
  </div>
  {@render children()}
</section>
