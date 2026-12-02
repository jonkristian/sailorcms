<script lang="ts">
  import type { ClassValue } from 'svelte/elements';

  /** A small rounded count beside a label; `title` says what it counts. */
  let {
    count,
    title,
    class: className
  }: { count: number; title?: string; class?: ClassValue } = $props();
</script>

<span class={['rounded-full px-1.5 font-normal tabular-nums', className]} {title}>{count}</span>
