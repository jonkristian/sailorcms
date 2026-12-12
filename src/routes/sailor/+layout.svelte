<script lang="ts">
  import { Toaster } from 'svelte-sonner';
  import { ModeWatcher } from 'mode-watcher';
  import * as Tooltip from 'sailorcms/components/ui/tooltip/index.js';
  import AppRail from 'sailorcms/components/sailor/dashboard/layout/app-rail.svelte';
  import MobileNav from 'sailorcms/components/sailor/dashboard/layout/mobile-nav.svelte';
  import ConfirmHost from 'sailorcms/components/sailor/dialogs/ConfirmHost.svelte';
  import GlobalSearch from 'sailorcms/components/sailor/dashboard/layout/global-search.svelte';
  import ShortcutsDialog from 'sailorcms/components/sailor/ShortcutsDialog.svelte';
  import {
    buildAdminNav,
    type AdminNavData
  } from 'sailorcms/components/sailor/dashboard/layout/admin-nav';
  import { page } from '$app/state';
  import { getPageTitle } from 'sailorcms/core/ui/page-title';
  import { toast } from 'sailorcms/core/ui/toast';
  import { afterNavigate, goto } from '$app/navigation';
  import { toggleEditorLayout } from 'sailorcms/components/sailor/editor/editor-layout.svelte';
  import 'sailorcms/styles/sailor.css';

  let { children, data } = $props();

  let pageTitle = $derived(getPageTitle(page.url.pathname));

  const navData = $derived({
    collections: data.navData?.collections ?? [],
    globals: data.navData?.globals ?? [],
    canViewSettings: data.navData?.canViewSettings ?? false,
    canViewUsers: data.navData?.canViewUsers ?? false,
    canViewFiles: data.navData?.canViewFiles ?? false,
    canViewRecovery: data.navData?.canViewRecovery ?? false,
    alerts: data.navData?.alerts ?? []
  } as AdminNavData);
  const nav = $derived(buildAdminNav(navData));
  const user = $derived(
    page.data.user as { name: string; email?: string; image?: string | null } | undefined
  );

  afterNavigate(({ to }) => {
    if (!to) return;
    const error = to.url.searchParams.get('error');
    if (!error) return;
    toast.error(error, { id: `redirect-error:${error}` });
    const url = new URL(to.url);
    url.searchParams.delete('error');
    goto(url.toString(), { replace: true });
  });
</script>

<!-- Power editing is the user's, not a page's, so it switches from anywhere -->
<svelte:window
  onkeydown={(e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === '.') {
      e.preventDefault();
      toggleEditorLayout();
    }
  }}
/>

<svelte:head>
  <title>{pageTitle}</title>
</svelte:head>

<!-- --header-height is the mobile top bar; sticky parts of pages sit below it -->
<Tooltip.Provider>
  <div class="flex min-h-svh [--header-height:3.5rem] md:[--header-height:0px]">
    <AppRail {nav} alerts={navData.alerts} {user} />
    <div class="flex min-w-0 flex-1 flex-col">
      <MobileNav {nav} alerts={navData.alerts} {user} />
      <main class="@container/main flex flex-1 flex-col pb-8 has-[>[data-editor-layout]]:pb-0">
        {@render children()}
      </main>
    </div>
  </div>
</Tooltip.Provider>

<GlobalSearch />
<ShortcutsDialog />
<ConfirmHost />
<Toaster duration={3000} />
<ModeWatcher defaultMode="system" track={true} />
