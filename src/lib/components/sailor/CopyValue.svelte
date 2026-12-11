<script lang="ts">
  import Copy from '@lucide/svelte/icons/copy';
  import IconAction from './editor/IconAction.svelte';
  import { toast } from 'sailorcms/core/ui/toast';

  /**
   * A value to copy: in a muted box with a copy button, or `inline` as one small button
   * in a line of details. `display` shows a shorter form; the whole `value` is copied.
   */
  let {
    value,
    display = value,
    label,
    copied,
    failed,
    inline = false
  }: {
    value: string;
    display?: string;
    /** What the value is: the button's label, and shown before it when `inline`. */
    label: string;
    /** Toasts after copying. */
    copied: string;
    failed?: string;
    inline?: boolean;
  } = $props();

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(copied);
    } catch {
      if (failed) toast.error(failed);
    }
  }
</script>

{#if inline}
  <button
    type="button"
    class="hover:text-foreground inline-flex items-center gap-1 transition-colors"
    title={value}
    onclick={copy}
  >
    {label}
    <code class="text-xs">{display}</code>
    <Copy class="size-3" />
  </button>
{:else}
  <div class="flex min-w-0 items-center gap-1">
    <code class="bg-muted min-w-0 rounded px-2 py-1 text-xs break-all">{display}</code>
    <IconAction icon={Copy} {label} onclick={copy} />
  </div>
{/if}
