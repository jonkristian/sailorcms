<script lang="ts">
  import { getStatusBadge } from 'sailorcms/core/ui/status-badge';

  /** A status as a small dot, with its label unless `label` is false. */
  let { status, label = true }: { status: string | null | undefined; label?: boolean } = $props();
  const badge = $derived(getStatusBadge(status));
</script>

<span class="inline-flex items-center gap-1.5" title={label ? undefined : badge.label}>
  <span class={['size-2 shrink-0 rounded-full', badge.dot]} aria-hidden="true"></span>
  {#if label}{badge.label}{:else}<span class="sr-only">{badge.label}</span>{/if}
</span>
