<script lang="ts">
  import { page } from '$app/state';
  import * as DropdownMenu from 'sailorcms/components/ui/dropdown-menu/index.js';
  import * as Popover from 'sailorcms/components/ui/popover/index.js';
  import Search from '@lucide/svelte/icons/search';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import * as Tooltip from 'sailorcms/components/ui/tooltip/index.js';
  import Kbd from 'sailorcms/components/sailor/Kbd.svelte';
  import { uiPreference, setUiPreference } from 'sailorcms/components/sailor/ui-preferences.svelte';
  import { m } from '$sailor/i18n';
  import SailLogo from 'sailorcms/components/sailor/harbour/SailLogo.svelte';
  import { isActiveLink, type NavLink } from './admin-nav';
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

  // The narrow icon rail, or the wide menu with labels; remembered per user, and apart in
  // an item's editor, which starts with the rail so the page has room
  const key = $derived(
    page.route.id === '/sailor/collections/[slug]/[id]' ? 'editor_nav_expanded' : 'nav_expanded'
  );
  const expanded = $derived(!!uiPreference(key));
  const toggle = () => setUiPreference(key, !expanded);
</script>

{#snippet entry(link: NavLink)}
  {const active = $derived(isActiveLink(link, page.url.pathname))}
  {#if link.children && link.children.length > 1}
    <!-- A section with several entries opens a list of them -->
    <DropdownMenu.Root>
      <DropdownMenu.Trigger>
        {#snippet child({ props })}
          <RailButton label={link.label} icon={link.icon} {active} tooltip={false} {...props} />
        {/snippet}
      </DropdownMenu.Trigger>
      <DropdownMenu.Content side="right" align="start" sideOffset={8} class="w-56">
        <DropdownMenu.Label>{link.label}</DropdownMenu.Label>
        {#each link.children as item (item.key)}
          <DropdownMenu.Item>
            {#snippet child({ props })}
              <a
                href={item.href}
                {...props}
                aria-current={isActiveLink(item, page.url.pathname) ? 'page' : undefined}
              >
                <item.icon />{item.label}
              </a>
            {/snippet}
          </DropdownMenu.Item>
        {/each}
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  {:else}
    <RailButton
      label={link.label}
      icon={link.icon}
      href={link.children?.[0]?.href ?? link.href}
      {active}
    />
  {/if}
{/snippet}

<!-- A tab on the menu's edge, level with the logo, half over the page: it opens and
     closes the menu itself, so it isn't one of the entries. The hover tint is see-through,
     so it's laid over the tab's own colour rather than replacing it -->
{#snippet toggleTab()}
  {const label = $derived(expanded ? m.nav_collapse() : m.nav_expand())}
  <Tooltip.Root>
    <Tooltip.Trigger>
      {#snippet child({ props })}
        <button
          type="button"
          {...props}
          aria-label={label}
          aria-expanded={expanded}
          onclick={toggle}
          class="bg-sidebar border-sidebar-border text-sidebar-foreground/70 hover:text-sidebar-foreground focus-visible:ring-sidebar-ring absolute top-5 -right-3 flex size-6 items-center justify-center rounded-full border shadow-sm transition-colors hover:shadow-[inset_0_0_0_1rem_var(--sidebar-accent)] focus-visible:ring-2 focus-visible:outline-none"
        >
          {#if expanded}<ChevronLeft class="size-3.5" />{:else}<ChevronRight
              class="size-3.5"
            />{/if}
        </button>
      {/snippet}
    </Tooltip.Trigger>
    <Tooltip.Content side="right" sideOffset={8}>{label}</Tooltip.Content>
  </Tooltip.Root>
{/snippet}

<nav
  class={[
    'bg-sidebar text-sidebar-foreground dark:border-sidebar-border sticky top-0 z-30 hidden h-svh shrink-0 flex-col gap-1 py-3 md:flex dark:border-r',
    expanded ? 'w-60 px-3' : 'w-16 items-center'
  ]}
  aria-label={m.nav_main_label()}
>
  {@render toggleTab()}
  {#if expanded}
    <a
      href="/sailor"
      class="mb-3 flex items-center gap-2 rounded-lg p-1 text-lg font-bold"
      aria-label={m.nav_dashboard()}
    >
      <SailLogo class="size-8" color />Sailor
    </a>
    <button
      type="button"
      onclick={() => (globalSearch.open = true)}
      class="border-sidebar-border text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground mb-2 flex h-10 items-center gap-3 rounded-lg border px-3 text-sm"
    >
      <Search class="size-4 shrink-0" />
      <span class="flex-1 truncate text-left">{m.omnibar_placeholder()}</span>
      <Kbd keys="Ctrl K" class="max-sm:hidden" />
    </button>
    <div class="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
      <NavList {nav} />
    </div>
    <!-- At the foot, as in the icon rail, where scrolling the menu can't hide them -->
    {#if alerts.length}<AdminAlerts {alerts} class="mt-2" />{/if}
    <div class="flex items-center gap-2 pt-2">
      {#if user}
        <UserMenu {user} />
        <span class="min-w-0 truncate text-sm font-medium">{user.name}</span>
      {/if}
    </div>
  {:else}
    <a href="/sailor" class="mb-3 rounded-lg p-1" aria-label={m.nav_dashboard()}>
      <SailLogo class="size-8" color />
    </a>
    <RailButton
      label={m.omnibar_placeholder()}
      icon={Search}
      class="border-sidebar-border mb-2 border"
      onclick={() => (globalSearch.open = true)}
    />
    {#each nav.main as link (link.key)}{@render entry(link)}{/each}

    <div class="mt-auto flex flex-col items-center gap-1">
      {#if alerts.length}
        <Popover.Root>
          <Popover.Trigger>
            {#snippet child({ props })}
              <RailButton
                label={m.nav_alerts()}
                icon={TriangleAlert}
                badge={alerts.length}
                tooltip={false}
                {...props}
              />
            {/snippet}
          </Popover.Trigger>
          <Popover.Content side="right" align="end" sideOffset={8} class="w-72 p-2">
            <AdminAlerts {alerts} />
          </Popover.Content>
        </Popover.Root>
      {/if}
      {#each nav.system as link (link.key)}{@render entry(link)}{/each}
      {#if user}<div class="mt-2"><UserMenu {user} /></div>{/if}
    </div>
  {/if}
</nav>
