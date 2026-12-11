<script lang="ts">
  import Page from 'sailorcms/components/sailor/Page.svelte';
  import EmptyState from 'sailorcms/components/sailor/EmptyState.svelte';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import LinkList from 'sailorcms/components/sailor/LinkList.svelte';
  import LinkRow from 'sailorcms/components/sailor/LinkRow.svelte';
  import SettingsSection from 'sailorcms/components/sailor/settings/SettingsSection.svelte';
  import Inbox from '@lucide/svelte/icons/inbox';
  import { m } from '$sailor/i18n';
  import type { PageData } from './$types';

  const { data }: { data: PageData } = $props();

  type ListEntry = {
    href: string;
    label: string;
    count: number;
  };

  const filesEntry = $derived<ListEntry[]>(
    data.filesCount > 0
      ? [
          {
            href: '/sailor/recovery/files',
            label: m.recovery_section_files(),
            count: data.filesCount
          }
        ]
      : []
  );

  const collectionEntries = $derived<ListEntry[]>(
    data.collections.map((c) => ({
      href: `/sailor/recovery/collections/${c.slug}`,
      label: c.label,
      count: c.count
    }))
  );

  const globalEntries = $derived<ListEntry[]>(
    data.globals.map((g) => ({
      href: `/sailor/recovery/globals/${g.slug}`,
      label: g.label,
      count: g.count
    }))
  );
</script>

<svelte:head>
  <title>{m.recovery_page_title()} - Sailor CMS</title>
</svelte:head>

{#snippet section(title: string, entries: ListEntry[])}
  {#if entries.length}
    <SettingsSection {title}>
      <LinkList>
        {#each entries as entry (entry.href)}
          <LinkRow href={entry.href} label={entry.label} count={entry.count} />
        {/each}
      </LinkList>
    </SettingsSection>
  {/if}
{/snippet}

<Page>
  <Header
    title={m.recovery_page_title()}
    description={m.recovery_page_description()}
    itemCount={data.totalItems}
    showCountBadge={true}
  />

  {#if data.totalItems === 0}
    <EmptyState icon={Inbox} title={m.recovery_empty_title()} text={m.recovery_empty_text()} />
  {:else}
    <div class="flex flex-col gap-8">
      {@render section(m.recovery_section_files(), filesEntry)}
      {@render section(m.recovery_section_collections(), collectionEntries)}
      {@render section(m.recovery_section_globals(), globalEntries)}
    </div>
  {/if}
</Page>
