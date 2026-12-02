<script lang="ts">
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import CountPill from 'sailorcms/components/sailor/CountPill.svelte';
  import Inbox from '@lucide/svelte/icons/inbox';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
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
    <!-- Sized like the other lists: a section heading as in settings, 14px titles in
         46px rows, the count as the small pill -->
    <section class="flex flex-col gap-3">
      <h2 class="font-bold">{title}</h2>
      <div class="bg-card ring-border divide-border divide-y rounded-xl ring-1">
        {#each entries as entry (entry.href)}
          <a
            href={entry.href}
            class="hover:bg-muted/40 flex min-h-11.5 items-center justify-between gap-3 px-4 text-sm font-medium transition-colors first:rounded-t-xl last:rounded-b-xl"
          >
            {entry.label}
            <span class="flex items-center gap-2">
              <CountPill count={entry.count} class="bg-muted text-muted-foreground text-xs" />
              <ChevronRight class="text-muted-foreground size-4" />
            </span>
          </a>
        {/each}
      </div>
    </section>
  {/if}
{/snippet}

<div class="container mx-auto flex flex-col gap-4 px-6 pb-10">
  <Header
    title={m.recovery_page_title()}
    description={m.recovery_page_description()}
    itemCount={data.totalItems}
    showCountBadge={true}
  />

  {#if data.totalItems === 0}
    <div class="flex flex-col items-center gap-2 rounded-xl border border-dashed p-12 text-center">
      <Inbox class="text-muted-foreground size-8" />
      <h3 class="text-lg font-medium">{m.recovery_empty_title()}</h3>
      <p class="text-muted-foreground">{m.recovery_empty_text()}</p>
    </div>
  {:else}
    <div class="flex flex-col gap-8">
      {@render section(m.recovery_section_files(), filesEntry)}
      {@render section(m.recovery_section_collections(), collectionEntries)}
      {@render section(m.recovery_section_globals(), globalEntries)}
    </div>
  {/if}
</div>
