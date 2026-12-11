<script lang="ts">
  import Page from 'sailorcms/components/sailor/Page.svelte';
  import EmptyState from 'sailorcms/components/sailor/EmptyState.svelte';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import LinkList from 'sailorcms/components/sailor/LinkList.svelte';
  import LinkRow from 'sailorcms/components/sailor/LinkRow.svelte';
  import Inbox from '@lucide/svelte/icons/inbox';
  import { m } from '$sailor/i18n';
  import type { PageData } from './$types';

  const { data }: { data: PageData } = $props();

  // One list: files, then each collection and global with deleted items, its kind beside it
  const entries = $derived([
    ...(data.filesCount > 0
      ? [
          {
            href: '/sailor/recovery/files',
            label: m.recovery_section_files(),
            count: data.filesCount,
            meta: undefined
          }
        ]
      : []),
    ...data.collections.map((c) => ({
      href: `/sailor/recovery/collections/${c.slug}`,
      label: c.label,
      count: c.count,
      meta: m.recovery_section_collections()
    })),
    ...data.globals.map((g) => ({
      href: `/sailor/recovery/globals/${g.slug}`,
      label: g.label,
      count: g.count,
      meta: m.recovery_section_globals()
    }))
  ]);
</script>

<svelte:head>
  <title>{m.recovery_page_title()} - Sailor CMS</title>
</svelte:head>

<Page narrow>
  {#snippet header()}
    <Header
      title={m.recovery_page_title()}
      description={m.recovery_page_description()}
      itemCount={data.totalItems}
      showCountBadge={true}
    />
  {/snippet}

  {#if data.totalItems === 0}
    <EmptyState icon={Inbox} title={m.recovery_empty_title()} text={m.recovery_empty_text()} />
  {:else}
    <LinkList>
      {#each entries as entry (entry.href)}
        <LinkRow href={entry.href} label={entry.label} meta={entry.meta} count={entry.count} />
      {/each}
    </LinkList>
  {/if}
</Page>
