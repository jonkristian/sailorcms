<script lang="ts">
  import * as Sheet from 'sailorcms/components/ui/sheet/index.js';
  import Menu from '@lucide/svelte/icons/menu';
  import Search from '@lucide/svelte/icons/search';
  import { m } from '$sailor/i18n';
  import SailLogo from 'sailorcms/components/sailor/harbour/SailLogo.svelte';
  import type { NavLink } from './admin-nav';
  import type { AdminAlert } from 'sailorcms/core/admin/alerts';
  import { globalSearch } from './search-state.svelte';
  import RailButton from './rail-button.svelte';
  import UserMenu from './user-menu.svelte';
  import AdminAlerts from './admin-alerts.svelte';
  import NavList from './nav-list.svelte';

  let {
    nav,
    alerts = [],
    user
  }: {
    nav: { main: NavLink[]; system: NavLink[] };
    alerts?: AdminAlert[];
    user?: { name: string; email?: string; image?: string | null } | null;
  } = $props();

  let open = $state(false);
</script>

<header
  class="bg-sidebar text-sidebar-foreground sticky top-0 z-40 flex h-(--header-height) items-center gap-2 px-3 md:hidden"
>
  <a href="/sailor" class="flex items-center gap-2 font-bold" aria-label={m.nav_dashboard()}>
    <SailLogo class="size-7" color />Sailor
  </a>
  <div class="ml-auto flex items-center gap-1">
    <RailButton
      label={m.omnibar_placeholder()}
      icon={Search}
      tooltip={false}
      onclick={() => (globalSearch.open = true)}
    />
    {#if user}<UserMenu {user} side="bottom" />{/if}
    <Sheet.Root bind:open>
      <Sheet.Trigger>
        {#snippet child({ props })}
          <RailButton
            label={m.nav_open_menu()}
            icon={Menu}
            badge={alerts.length || undefined}
            tooltip={false}
            {...props}
          />
        {/snippet}
      </Sheet.Trigger>
      <Sheet.Content
        side="left"
        class="bg-sidebar text-sidebar-foreground flex w-72 flex-col gap-0 overflow-y-auto p-3"
      >
        <Sheet.Title class="sr-only">{m.nav_main_label()}</Sheet.Title>
        <nav class="pt-8" aria-label={m.nav_main_label()}>
          <NavList {nav} onNavigate={() => (open = false)} />
        </nav>
        {#if alerts.length}<AdminAlerts {alerts} class="mt-auto pt-3" />{/if}
      </Sheet.Content>
    </Sheet.Root>
  </div>
</header>
