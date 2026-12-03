<script lang="ts">
  import type { ClassValue } from 'svelte/elements';

  /**
   * A small rounded count beside a label; `title` says what it counts. Muted on
   * the page; on a muted surface, pass a `bg-background` class.
   */
  let {
    count,
    title,
    class: className
  }: { count: number; title?: string; class?: ClassValue } = $props();
</script>

<span
  class={[
    'bg-muted text-muted-foreground rounded-full px-1.5 text-xs font-normal tabular-nums',
    className
  ]}
  {title}>{count}</span
>
