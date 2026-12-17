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

<!-- A row across the screen that centres the bar, so the bar can be as wide as the screen
     allows (a bar at left: 50% only gets half of it). Full width on phones, the first item
     (its label) on the left and the rest on the right -->
<div class="pointer-events-none fixed inset-x-0 bottom-6 z-30 flex justify-center px-4">
  <div
    class="bg-sidebar text-sidebar-foreground pointer-events-auto flex flex-wrap items-center gap-1 rounded-xl p-2 pl-4 shadow-2xl max-sm:w-full dark:bg-[#050d14] max-sm:[&>:first-child]:mr-auto"
    {role}
    aria-label={label}
  >
    {@render children()}
  </div>
</div>
