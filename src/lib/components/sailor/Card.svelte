<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { ClassValue } from 'svelte/elements';

  /**
   * The admin's one card box: one radius, one ring. `divided` puts lines between its rows,
   * `danger` rings it red, `plain` leaves the box off (a card in a side panel).
   */
  let {
    divided = false,
    danger = false,
    plain = false,
    element = 'div',
    class: className,
    children
  }: {
    divided?: boolean;
    danger?: boolean;
    plain?: boolean;
    element?: 'div' | 'section';
    class?: ClassValue;
    children: Snippet;
  } = $props();
</script>

<svelte:element
  this={element}
  class={[
    !plain && 'bg-card rounded-xl ring-1 [--input-bg:var(--input-on-card)]',
    !plain && (danger ? 'ring-destructive/40' : 'ring-border'),
    !plain && divided && 'divide-border divide-y',
    className
  ]}
>
  {@render children()}
</svelte:element>
