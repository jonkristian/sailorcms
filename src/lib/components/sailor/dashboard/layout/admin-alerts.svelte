<script lang="ts">
  import type { AdminAlert, AdminAlertKind } from 'sailorcms/core/admin/alerts';
  import type { Component } from 'svelte';
  import MailWarning from '@lucide/svelte/icons/mail-warning';
  import AlertCircle from '@lucide/svelte/icons/alert-circle';

  let {
    alerts,
    class: className = ''
  }: {
    alerts: AdminAlert[];
    class?: string;
  } = $props();

  // `Record<AdminAlertKind, Component>` forces this map to stay exhaustive —
  // adding a new kind in alerts.ts without adding an icon here is a type
  // error rather than a silent fallback at runtime.
  const ICON_BY_KIND: Record<AdminAlertKind, Component<any>> = {
    mail: MailWarning
  };
</script>

<!-- On the dark sidebar: light text like its other items, the icon and an edge in the
     sidebar's red, so a problem stands out and still reads -->
{#if alerts.length > 0}
  <div class={['flex flex-col gap-2', className]}>
    {#each alerts as alert (alert.id)}
      {const Icon = $derived(ICON_BY_KIND[alert.kind] ?? AlertCircle)}
      <svelte:element
        this={alert.href ? 'a' : 'div'}
        href={alert.href}
        class={[
          'bg-sidebar-accent text-sidebar-foreground border-sidebar-destructive flex items-start gap-2 rounded-md border-l-2 px-3 py-2 text-xs leading-snug',
          alert.href && 'hover:bg-sidebar-accent/70 transition-colors'
        ]}
      >
        <Icon class="text-sidebar-destructive mt-px size-4 shrink-0" />
        <span class="flex min-w-0 flex-col gap-1">
          <span class="font-semibold">{alert.title}</span>
          <span class="text-sidebar-foreground/70">{alert.description}</span>
        </span>
      </svelte:element>
    {/each}
  </div>
{/if}
