<script lang="ts">
  import type { Component } from 'svelte';

  /**
   * A quiet icon button for the actions on an editor card or group.
   * Extra props pass through, so it can be a menu or popover trigger.
   */
  let {
    icon: Icon,
    label,
    onclick,
    disabled = false,
    ...rest
  }: {
    icon: Component;
    label: string;
    onclick?: (e: MouseEvent) => void;
    disabled?: boolean;
    [key: string]: unknown;
  } = $props();
</script>

<button
  type="button"
  {onclick}
  {disabled}
  aria-label={label}
  title={label}
  {...rest}
  class="text-muted-foreground hover:bg-muted hover:text-foreground data-[state=open]:bg-muted aria-pressed:bg-secondary aria-pressed:text-primary-ink flex size-8 shrink-0 items-center justify-center rounded-lg disabled:pointer-events-none disabled:opacity-50"
>
  <Icon class="size-4" />
</button>
