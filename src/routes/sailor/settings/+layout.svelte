<script lang="ts">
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
  import Menu from '@lucide/svelte/icons/menu';
  import { m } from '$sailor/i18n';
  import * as Sheet from 'sailorcms/components/ui/sheet/index.js';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import HeaderSectionScope from 'sailorcms/components/sailor/HeaderSectionScope.svelte';
  import EditorLayout from 'sailorcms/components/sailor/editor/EditorLayout.svelte';
  import { isPower } from 'sailorcms/components/sailor/editor/editor-layout.svelte';
  import { HeaderSection } from 'sailorcms/components/sailor/header-context.svelte';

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

  // Phones: the menu opens as a sheet, and closes on a pick
  let mobileNavOpen = $state(false);
  const power = $derived(isPower());

  // Laid out like the editor: the menu on the left, the page with its own side panel
  // (`SettingsPage`). The page's title and description come from the menu, its actions from
  // its `Header`, all in the header under Settings.
  const section = new HeaderSection();
  const { actions: pageActions, ...pageHeader } = $derived(section.header?.() ?? {});
  const current = $derived(
    groups.flatMap((group) => group.items).find((item) => item.href === page.url.pathname)
  );
</script>

{#snippet nav(onPick?: () => void)}
  <nav class={['flex flex-col', power ? 'gap-4' : 'gap-6']} aria-label={m.settings_page_title()}>
    {#each groups as group (group.label)}
      <div class="flex flex-col gap-0.5">
        <h2 class="text-muted-foreground px-2 pb-1 text-[13px] font-semibold">{group.label}</h2>
        {#each group.items as item (item.href)}
          <a
            href={item.href}
            onclick={onPick}
            aria-current={page.url.pathname === item.href ? 'page' : undefined}
            class="hover:bg-muted aria-[current=page]:bg-secondary flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm font-medium aria-[current=page]:font-semibold"
          >
            <item.icon class="text-muted-foreground size-4 shrink-0" />
            <span class="min-w-0 flex-1 truncate">{item.label}</span>
            {#if item.badge}
              <span
                class={[
                  'rounded-full px-1.5 text-xs font-semibold',
                  item.badge.alert
                    ? 'bg-destructive/10 text-destructive'
                    : 'bg-muted text-muted-foreground'
                ]}
              >
                {item.badge.text}
              </span>
            {/if}
          </a>
        {/each}
      </div>
    {/each}
  </nav>
{/snippet}

<Header
  {...pageHeader}
  title={current?.label ?? m.settings_page_title()}
  description={current?.description}
  contained={false}
  compact={power}
>
  {#snippet eyebrow()}
    <a href="/sailor/settings" class="text-muted-foreground hover:text-foreground text-sm"
      >{m.settings_page_title()}</a
    >
  {/snippet}
  {#snippet actions()}
    {@render pageActions?.()}
    <Sheet.Root bind:open={mobileNavOpen}>
      <Sheet.Trigger>
        {#snippet child({ props })}
          <Button {...props} variant="outline" size="lg" class="xl:hidden">
            <Menu />{m.settings_nav_open_menu()}
          </Button>
        {/snippet}
      </Sheet.Trigger>
      <Sheet.Content side="right" class="w-72 p-0">
        <Sheet.Header class="border-b px-4 py-3">
          <Sheet.Title>{m.settings_nav_open_menu()}</Sheet.Title>
        </Sheet.Header>
        <div class="overflow-y-auto p-3">{@render nav(() => (mobileNavOpen = false))}</div>
      </Sheet.Content>
    </Sheet.Root>
  {/snippet}
</Header>

{#snippet menu()}{@render nav()}{/snippet}

<EditorLayout fill aside={menu}>
  <HeaderSectionScope {section}>{@render children()}</HeaderSectionScope>
</EditorLayout>
