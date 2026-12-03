<script lang="ts">
  import ConfirmDialog from './ConfirmDialog.svelte';
  import { confirmState } from 'sailorcms/core/ui/confirm.svelte';

  /** The dialog behind `confirm()`; mounted once in the admin layout. */
  const request = $derived(confirmState.current);
</script>

{#if request}
  <ConfirmDialog
    open
    title={request.title}
    description={request.description}
    body={request.body}
    confirmLabel={request.confirmLabel}
    destructive={request.destructive}
    onConfirm={() => request.answer(true)}
    onCancel={() => request.answer(false)}
  />
{/if}
