<script lang="ts">
  import { page } from '$app/state';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import EmptyState from 'sailorcms/components/sailor/EmptyState.svelte';
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import { m } from '$sailor/i18n';

  // Inside the admin's layout, so the rail stays and the way out is one click
  const missing = $derived(page.status === 404);
  const errorId = $derived((page.error as { errorId?: string } | null)?.errorId);
</script>

<svelte:head>
  <title>{missing ? m.error_not_found_title() : m.error_failed_title()} - Sailor CMS</title>
</svelte:head>

<div class="container mx-auto flex flex-col px-4 py-12 sm:px-6">
  <EmptyState
    icon={CircleAlert}
    title={missing ? m.error_not_found_title() : m.error_failed_title()}
    text={missing ? m.error_not_found_text() : m.error_failed_text()}
  >
    <Button onclick={() => location.reload()} variant="outline">{m.error_reload()}</Button>
    <Button href="/sailor">{m.nav_dashboard()}</Button>
  </EmptyState>
  {#if errorId}
    <p class="text-muted-foreground pt-3 text-center text-xs">
      {m.error_reference({ id: errorId })}
    </p>
  {/if}
</div>
