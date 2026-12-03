<script lang="ts">
  import X from '@lucide/svelte/icons/x';

  /** A small ✕ that empties a field or filter; the caller places it. */
  let {
    label,
    onclick,
    class: className = ''
  }: { label: string; onclick: () => void; class?: string } = $props();
</script>

<button
  type="button"
  {onclick}
  title={label}
  aria-label={label}
  class={[
    'text-muted-foreground hover:text-foreground focus-visible:ring-ring rounded p-0.5 outline-none focus-visible:ring-2',
    className
  ]}
>
  <X class="size-3.5" />
</button>
