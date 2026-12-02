<script lang="ts">
  import type { Snippet } from 'svelte';

  /**
   * A dark bar floating at the bottom of the screen, for what's waiting on you: the rows
   * you picked, or changes to save. `button` styles its buttons alike.
   */
  let {
    label,
    role = 'toolbar',
    children
  }: { label: string; role?: 'toolbar' | 'status'; children: Snippet } = $props();
</script>

<div
  class="bg-sidebar text-sidebar-foreground fixed bottom-6 left-1/2 z-30 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center gap-1 rounded-xl p-1.5 pl-4 shadow-2xl"
  {role}
  aria-label={label}
>
  {@render children()}
</div>
