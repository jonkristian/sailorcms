<script lang="ts">
  import type { ClassValue } from 'svelte/elements';

  /**
   * A small rounded count beside a label; `title` says what it counts. Muted on the page
   * (on a muted surface, pass a `bg-background` class); `alert` and `warning` when the
   * count needs someone.
   */
  let {
    count,
    title,
    tone = 'muted',
    class: className
  }: {
    count: number | string;
    title?: string;
    tone?: 'muted' | 'alert' | 'warning';
    class?: ClassValue;
  } = $props();
</script>

<span
  class={[
    'rounded-full px-1.5 text-xs tabular-nums',
    tone === 'muted' && 'bg-muted text-muted-foreground font-normal',
    tone === 'alert' && 'bg-destructive/10 text-destructive font-semibold',
    tone === 'warning' && 'bg-warning/15 text-warning font-semibold',
    className
  ]}
  {title}>{count}</span
>
