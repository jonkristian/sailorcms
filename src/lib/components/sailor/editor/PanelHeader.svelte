<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import IconAction from './IconAction.svelte';
  import { m } from '$sailor/i18n';

  /** The top of a side panel that can be closed: its title, a muted line, the close button. */
  let { title, subtitle, onClose }: { title: string; subtitle?: string; onClose: () => void } =
    $props();
</script>

<div class="flex items-start gap-2">
  <div class="min-w-0 flex-1">
    <h2 class="truncate font-bold" {title}>{title}</h2>
    {#if subtitle}<p class="text-muted-foreground text-hint">{subtitle}</p>{/if}
  </div>
  <IconAction icon={X} label={m.common_close()} onclick={onClose} />
</div>
