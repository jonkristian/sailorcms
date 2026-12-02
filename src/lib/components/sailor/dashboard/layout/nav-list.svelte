<script lang="ts">
  import { page } from '$app/state';
  import type { AdminAlert } from 'sailorcms/core/admin/alerts';
  import { isActiveLink, type NavLink } from './admin-nav';
  import AdminAlerts from './admin-alerts.svelte';

  /**
   * The full menu with labels: sections with several entries list them under a heading.
   * Shared by the expanded desktop rail and the mobile menu.
   */
  let {
    nav,
    alerts = [],
    onNavigate
  }: {
    nav: { main: NavLink[]; system: NavLink[] };
    alerts?: AdminAlert[];
    /** Called after a link is followed, e.g. to close the mobile menu. */
    onNavigate?: () => void;
  } = $props();
</script>

{#snippet item(link: NavLink)}
  <a
    href={link.href}
    onclick={onNavigate}
    aria-current={isActiveLink(link, page.url.pathname) ? 'page' : undefined}
    class="hover:bg-sidebar-accent aria-[current=page]:bg-sidebar-primary aria-[current=page]:text-sidebar-primary-foreground flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium"
  >
    <link.icon class="size-4 shrink-0" /><span class="truncate">{link.label}</span>
  </a>
{/snippet}

<div class="flex flex-col gap-1">
  {#each nav.main as link (link.key)}
    {#if link.children?.length}
      <p class="text-sidebar-foreground/60 px-3 pt-3 pb-1 text-xs font-semibold">{link.label}</p>
      {#each link.children as entry (entry.key)}{@render item(entry)}{/each}
    {:else}
      {@render item(link)}
    {/if}
  {/each}
  <div class="border-sidebar-border my-2 border-t"></div>
  {#each nav.system as link (link.key)}{@render item(link)}{/each}
  {#if alerts.length}<AdminAlerts {alerts} class="mt-3" />{/if}
</div>
