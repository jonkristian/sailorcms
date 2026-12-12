<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import { m } from '$sailor/i18n';

  /** The chevron that opens and closes a card; it turns over when open. */
  let {
    open,
    onclick,
    name
  }: {
    open: boolean;
    onclick: (e: MouseEvent) => void;
    /** What it opens, for screen readers. */
    name?: string;
  } = $props();

  const label = $derived(open ? m.common_close() : m.editor_block_open());
</script>

<button
  type="button"
  {onclick}
  aria-expanded={open}
  aria-label={name ? `${label} ${name}` : label}
  title={label}
  class="text-muted-foreground hover:bg-muted hover:text-foreground flex size-8 shrink-0 items-center justify-center rounded-md"
>
  <ChevronDown
    class={['size-4 transition-transform duration-200 ease-out', open && 'rotate-180']}
  />
</button>
