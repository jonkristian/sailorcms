<script lang="ts">
  import { cn } from 'sailorcms/utils/shadcn.js';
  import { keyLabel } from 'sailorcms/core/ui/keys';

  /** A key or key combination, as shown in shortcut hints, with Mac keys on a Mac. */
  let { keys, class: className = '' }: { keys: string; class?: string } = $props();
</script>

<kbd
  class={cn(
    'bg-muted text-foreground rounded border px-1 font-sans text-[11px] font-medium whitespace-nowrap',
    className
  )}>{keyLabel(keys)}</kbd
>
