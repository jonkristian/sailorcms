<script lang="ts">
  import History from '@lucide/svelte/icons/history';
  import HeaderActionButton from './HeaderActionButton.svelte';
  import { headerRevisions } from 'sailorcms/core/ui/header-revisions.svelte';
  import { m } from '$sailor/i18n';
</script>

{#if headerRevisions.openHandler}
  <HeaderActionButton
    icon={History}
    title={headerRevisions.count > 0
      ? m.history_button_title_with_count({ count: headerRevisions.count })
      : m.history_button_title()}
    onclick={() => headerRevisions.openHandler?.()}
  />
{/if}
