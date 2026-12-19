<script lang="ts">
  import NavItem from 'sailorcms/components/sailor/nav/NavItem.svelte';
  import NavGroup from 'sailorcms/components/sailor/nav/NavGroup.svelte';
  import CountPill from 'sailorcms/components/sailor/CountPill.svelte';
  import type { Component } from 'svelte';
  import { page } from '$app/state';
  import Globe from '@lucide/svelte/icons/globe';
  import Shield from '@lucide/svelte/icons/shield';
  import Tags from '@lucide/svelte/icons/tags';
  import Search from '@lucide/svelte/icons/search';
  import Signpost from '@lucide/svelte/icons/signpost';
  import Import from '@lucide/svelte/icons/import';
  import Mail from '@lucide/svelte/icons/mail';
  import HardDrive from '@lucide/svelte/icons/hard-drive';
  import Database from '@lucide/svelte/icons/database';
  import { m } from '$sailor/i18n';
  import { isCompact } from 'sailorcms/components/sailor/editor/editor-layout.svelte';
  import { setSettingsShell } from 'sailorcms/components/sailor/settings/settings-context';

  const { data, children } = $props();

  type Item = {
    label: string;
    /** Under the title in the header. */
    description: string;
    href: string;
    icon: Component;
    badge?: { text: string; alert?: boolean };
  };

  // Grouped by what you're there to do; problems show as badges
  const groups = $derived<{ label: string; items: Item[] }[]>([
    {
      label: m.settings_group_site(),
      items: [
        {
          label: m.settings_nav_settings_label(),
          description: m.settings_page_description(),
          href: '/sailor/settings',
          icon: Globe
        }
      ]
    },
    {
      label: m.settings_group_people(),
      items: [
        {
          label: m.settings_nav_roles_label(),
          description: m.settings_roles_description(),
          href: '/sailor/settings/roles',
          icon: Shield
        }
      ]
    },
    {
      label: m.settings_group_content(),
      items: [
        {
          label: m.settings_nav_tags_label(),
          description: m.settings_taggables_description(),
          href: '/sailor/settings/tags',
          icon: Tags,
          badge: data.nav.tags ? { text: String(data.nav.tags) } : undefined
        },
        {
          label: m.settings_nav_redirects_label(),
          description: m.redirects_description(),
          href: '/sailor/settings/redirects',
          icon: Signpost,
          badge: data.nav.brokenLinks ? { text: String(data.nav.brokenLinks) } : undefined
        },
        {
          label: m.settings_nav_search_label(),
          description: m.settings_search_description(),
          href: '/sailor/settings/search',
          icon: Search
        },
        {
          label: m.settings_nav_import_label(),
          description: m.import_page_description(),
          href: '/sailor/settings/import',
          icon: Import
        }
      ]
    },
    {
      label: m.settings_group_system(),
      items: [
        {
          label: m.settings_nav_mail_label(),
          description: m.settings_mail_page_description(),
          href: '/sailor/settings/mail',
          icon: Mail,
          badge: data.nav.failedMail
            ? { text: m.settings_mail_failed({ count: data.nav.failedMail }), alert: true }
            : undefined
        },
        {
          label: m.settings_nav_storage_label(),
          description: m.settings_storage_description(),
          href: '/sailor/settings/storage',
          icon: HardDrive
        },
        {
          label: m.settings_nav_database_label(),
          description: m.settings_db_description(),
          href: '/sailor/settings/database',
          icon: Database
        }
      ]
    }
  ]);

  const compact = $derived(isCompact());
  const current = $derived(
    groups.flatMap((group) => group.items).find((item) => item.href === page.url.pathname)
  );

  // Each page draws its own header and menu column (`SettingsPage`) from this
  setSettingsShell({
    get title() {
      return current?.label ?? m.settings_page_title();
    },
    get description() {
      return current?.description;
    },
    nav,
    tabs
  });

  // The open page's pill scrolls into view, so it shows even far along the row
  const reveal = (el: HTMLElement) => el.scrollIntoView({ block: 'nearest', inline: 'center' });
</script>

{#snippet nav()}
  <nav class={['flex flex-col', compact ? 'gap-4' : 'gap-6']} aria-label={m.settings_page_title()}>
    {#each groups as group (group.label)}
      <NavGroup title={group.label}>
        {#each group.items as item (item.href)}
          <NavItem
            href={item.href}
            icon={item.icon}
            label={item.label}
            current={page.url.pathname === item.href}
            count={item.badge?.text}
            tone={item.badge?.alert ? 'alert' : 'muted'}
          />
        {/each}
      </NavGroup>
    {/each}
  </nav>
{/snippet}

{#snippet tabs()}
  <!-- Runs edge to edge of the page's padding, so pills scroll out under the edge -->
  <nav
    class="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-6 sm:px-6"
    aria-label={m.settings_page_title()}
  >
    {#each groups.flatMap((group) => group.items) as item (item.href)}
      {const current = $derived(page.url.pathname === item.href)}
      <a
        href={item.href}
        aria-current={current ? 'page' : undefined}
        class={[
          'text-hint flex shrink-0 items-center gap-2 rounded-full px-3 py-1 font-semibold whitespace-nowrap',
          current
            ? 'bg-foreground text-background'
            : 'bg-secondary text-muted-foreground hover:text-foreground'
        ]}
        {@attach current ? reveal : undefined}
      >
        {item.label}
        {#if item.badge}
          <CountPill count={item.badge.text} tone={item.badge.alert ? 'alert' : 'muted'} />
        {/if}
      </a>
    {/each}
  </nav>
{/snippet}

{@render children()}
