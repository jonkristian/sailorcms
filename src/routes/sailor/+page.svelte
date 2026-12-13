<script lang="ts">
  import Page from 'sailorcms/components/sailor/Page.svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import Plus from '@lucide/svelte/icons/plus';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import Upload from '@lucide/svelte/icons/upload';
  import FileText from '@lucide/svelte/icons/file-text';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import PencilLine from '@lucide/svelte/icons/pencil-line';
  import ImageOff from '@lucide/svelte/icons/image-off';
  import Languages from '@lucide/svelte/icons/languages';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import * as DropdownMenu from 'sailorcms/components/ui/dropdown-menu/index.js';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import HeaderActionButton from 'sailorcms/components/sailor/HeaderActionButton.svelte';
  import NeedsYou, { type Need } from 'sailorcms/components/sailor/dashboard/NeedsYou.svelte';
  import PickUp from 'sailorcms/components/sailor/dashboard/PickUp.svelte';
  import Logbook from 'sailorcms/components/sailor/dashboard/Logbook.svelte';
  import ContentOverview from 'sailorcms/components/sailor/dashboard/ContentOverview.svelte';
  import RecentMedia from 'sailorcms/components/sailor/dashboard/RecentMedia.svelte';
  import { getLucideIcon } from 'sailorcms/core/ui/lucide-icon';
  import { generateUUID } from 'sailorcms/core/utils/common';
  import { timeAgo } from 'sailorcms/utils/ui/datetime';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';
  import type { AdminAlert } from 'sailorcms/core/admin/alerts';
  import type { DashboardData } from 'sailorcms/remote/dashboard.remote';
  import { m } from '$sailor/i18n';
  import { headerMainDark } from 'sailorcms/components/sailor/header-buttons';

  let { data } = $props();

  const dash = $derived(data.dashboard as DashboardData);
  const locale = getUserLocale();

  const greeting = $derived.by(() => {
    const name = dash.me?.name.split(/\s+/)[0] ?? '';
    const hour = new Date().getHours();
    if (!name) return dash.siteInfo.name || m.dashboard_page_title();
    if (hour < 12) return m.dashboard_greeting_morning({ name });
    if (hour < 18) return m.dashboard_greeting_afternoon({ name });
    return m.dashboard_greeting_evening({ name });
  });

  const today = new Date().toLocaleDateString(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  });

  // Admin alerts, your drafts, items not in every language, then images missing alt text:
  // problems before reminders
  const needs = $derived<Need[]>([
    ...((page.data.navData?.alerts ?? []) as AdminAlert[]).map((alert) => ({
      key: `alert-${alert.id}`,
      icon: TriangleAlert,
      urgent: true,
      title: alert.title,
      detail: alert.description,
      action: m.dashboard_open(),
      href: alert.href ?? '/sailor/settings'
    })),
    ...dash.myDrafts.map((item) => ({
      key: `draft-${item.href}-${item.id}`,
      icon: PencilLine,
      title: item.title,
      detail: m.dashboard_needs_draft({
        type: item.typeLabel,
        time: timeAgo(item.updatedAt, locale)
      }),
      action: m.dashboard_open_draft(),
      href: item.href
    })),
    ...dash.content
      .filter((item) => item.untranslated)
      .map((item) => ({
        key: `untranslated-${item.slug}`,
        icon: Languages,
        title: m.dashboard_needs_untranslated_title({
          count: item.untranslated,
          type: item.label.toLowerCase()
        }),
        detail: m.dashboard_needs_untranslated_detail(),
        action: m.dashboard_needs_untranslated_action(),
        href: `${item.href}?view=untranslated`
      })),
    ...(dash.files.missingAlt
      ? [
          {
            key: 'missing-alt',
            icon: ImageOff,
            title: m.dashboard_needs_alt_title({ count: dash.files.missingAlt }),
            detail: m.dashboard_needs_alt_detail(),
            action: m.dashboard_needs_alt_action(),
            href: '/sailor/media'
          }
        ]
      : [])
  ]);

  const globals = $derived(
    ((page.data.navData?.globals ?? []) as { slug: string; name_plural: string }[]).map((g) => ({
      name: g.name_plural,
      href: `/sailor/globals/${g.slug}`
    }))
  );
  const canViewFiles = $derived(!!page.data.navData?.canViewFiles);
</script>

<svelte:head>
  <title>{m.dashboard_page_title()} - Sailor CMS</title>
</svelte:head>

<!-- Given to the header only with a site address, so its phone menu is never empty. An
     icon like the header's other page buttons; the address shows on hover -->
{#snippet siteLink()}
  <HeaderActionButton
    icon={ExternalLink}
    href={dash.siteInfo.url}
    title={m.dashboard_visit_site({ url: (dash.siteInfo.url ?? '').replace(/^https?:\/\//, '') })}
  />
{/snippet}

<Page>
  <Header title={greeting} actions={dash.siteInfo.url ? siteLink : undefined}>
    {#snippet eyebrow()}
      <p class="text-muted-foreground text-hint first-letter:uppercase">
        {today}{#if dash.siteInfo.name}, {dash.siteInfo.name}{/if}
      </p>
    {/snippet}
    {#snippet primary()}
      {#if dash.content.length || canViewFiles}
        <DropdownMenu.Root>
          <DropdownMenu.Trigger>
            {#snippet child({ props })}
              <Button
                size="lg"
                class={['px-4 font-semibold max-sm:px-3', headerMainDark]}
                {...props}
              >
                <Plus /><span class="max-sm:sr-only">{m.header_add_button()}</span><ChevronDown
                  class="size-3.5"
                />
              </Button>
            {/snippet}
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="end" class="w-56">
            {#each dash.content as item (item.slug)}
              {@const Icon = getLucideIcon(item.icon) ?? FileText}
              <DropdownMenu.Item onSelect={() => goto(`${item.href}/${generateUUID()}`)}>
                <Icon />{item.label}
              </DropdownMenu.Item>
            {/each}
            {#if canViewFiles}
              {#if dash.content.length}<DropdownMenu.Separator />{/if}
              <DropdownMenu.Item onSelect={() => goto('/sailor/media')}>
                <Upload />{m.dashboard_upload_files()}
              </DropdownMenu.Item>
            {/if}
          </DropdownMenu.Content>
        </DropdownMenu.Root>
      {/if}
    {/snippet}
  </Header>

  <div class="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
    <div class="flex min-w-0 flex-col gap-8">
      <NeedsYou {needs} />
      <PickUp items={dash.myRecent} />
      <Logbook items={dash.activity} meId={dash.me?.id} />
    </div>
    <aside class="flex flex-col gap-8">
      <ContentOverview content={dash.content} {globals} files={canViewFiles ? dash.files : null} />
      {#if canViewFiles}<RecentMedia files={dash.files.recent as any} />{/if}
    </aside>
  </div>
</Page>
