<script lang="ts">
  import type { Snippet } from 'svelte';
  import X from '@lucide/svelte/icons/x';
  import { m } from '$sailor/i18n';

  /** A tag as a small rounded chip; `onRemove` adds a remove button. */
  let { onRemove, children }: { onRemove?: () => void; children: Snippet } = $props();
</script>

<span
  class="bg-secondary text-primary-ink inline-flex max-w-full shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium"
>
  <span class="truncate">{@render children()}</span>
  {#if onRemove}
    <button
      type="button"
      onclick={onRemove}
      class="hover:text-foreground focus-visible:ring-ring -mr-1 rounded-full p-0.5 focus-visible:ring-2 focus-visible:outline-none"
      title={m.tags_remove_tag()}
      aria-label={m.tags_remove_tag()}
    >
      <X class="size-3" />
    </button>
  {/if}
</span>
