<script lang="ts">
  import Search from '@lucide/svelte/icons/search';

  /** A search box: the magnifier, a hidden label, and the browser's own clear button. */
  let {
    value = $bindable(''),
    placeholder,
    oninput,
    class: className = ''
  }: {
    value?: string;
    /** Also the field's label. */
    placeholder: string;
    oninput?: () => void;
    class?: string;
  } = $props();
</script>

<label
  class={[
    'border-input bg-background focus-within:ring-ring/50 flex h-9 items-center gap-2 rounded-md border px-2.5 focus-within:ring-3',
    className
  ]}
>
  <Search class="text-muted-foreground size-4 shrink-0" />
  <span class="sr-only">{placeholder}</span>
  <input
    type="search"
    bind:value
    {oninput}
    {placeholder}
    class="min-w-0 flex-1 bg-transparent text-sm outline-none"
  />
</label>
