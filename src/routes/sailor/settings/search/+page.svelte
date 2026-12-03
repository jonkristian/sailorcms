<script lang="ts">
  import { confirm } from 'sailorcms/core/ui/confirm.svelte';
  import SettingsSection from 'sailorcms/components/sailor/settings/SettingsSection.svelte';
  import type { PageData } from './$types';
  import { refreshAll } from '$app/navigation';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import { toast } from 'sailorcms/core/ui/toast';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import DataTable from 'sailorcms/components/sailor/table/DataTable.svelte';
  import SettingsCard from 'sailorcms/components/sailor/settings/SettingsCard.svelte';
  import SettingRow from 'sailorcms/components/sailor/settings/SettingRow.svelte';
  import WakeLoader from 'sailorcms/components/sailor/harbour/WakeLoader.svelte';
  import { reindexSearchIndex } from 'sailorcms/remote/search-index.remote.js';
  import { m } from '$sailor/i18n';
  import { formatRelativeTime, formatTimestamp } from 'sailorcms/core/utils/date';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';

  const { data }: { data: PageData } = $props();

  let reindexing = $state(false);

  type Health = NonNullable<PageData['health']>;

  // DataTable keys its rows by `id`
  const entityRows = $derived(
    (data.health?.perEntity ?? []).map((row) => ({
      ...row,
      id: `${row.entityType}:${row.entityName}`
    }))
  );
  const localeRows = $derived(
    (data.health?.perLocale ?? []).map((row) => ({ ...row, id: row.locale ?? '__null__' }))
  );
  const hasLocales = $derived(localeRows.some((row) => row.locale !== null));

  const entityColumns = [
    { key: 'entityName', label: m.settings_search_col_name() },
    { key: 'entityType', label: m.settings_search_col_type(), width: 120 },
    { key: 'count', label: m.settings_search_col_rows(), width: 100 },
    { key: 'lastUpdatedAt', label: m.settings_search_col_last_updated(), width: 150 },
    { key: 'searchableInTemplate', label: m.settings_search_col_public(), width: 150 }
  ];
  const localeColumns = [
    { key: 'locale', label: m.settings_search_col_locale() },
    { key: 'count', label: m.settings_search_col_rows(), width: 100 }
  ];

  async function reindex() {
    const ok = await confirm({
      title: m.settings_search_reindex_button(),
      body: m.settings_search_reindex_confirm(),
      confirmLabel: m.settings_search_reindex_button()
    });
    if (!ok) return;
    reindexing = true;
    try {
      const result = await reindexSearchIndex({});
      if (result.success) {
        toast.success(
          m.settings_search_reindex_complete({ indexed: result.indexed, skipped: result.skipped })
        );
        await refreshAll();
      } else {
        toast.error(result.error || m.settings_search_reindex_failed());
      }
    } catch {
      toast.error(m.settings_search_reindex_failed());
    } finally {
      reindexing = false;
    }
  }
</script>

<svelte:head>
  <title>{m.settings_search_page_title()} - Sailor CMS</title>
</svelte:head>

<Header title={m.settings_nav_search_label()} description={m.settings_search_description()} />

{#snippet dot(on: boolean, label: string)}
  <span class="flex items-center gap-1.5 text-sm">
    <span class={['size-2 shrink-0 rounded-full', on ? 'bg-success' : 'bg-muted-foreground/40']}
    ></span>
    {label}
  </span>
{/snippet}

{#snippet when(date: Health['lastUpdatedAt'])}
  {#if date}
    <span class="text-muted-foreground text-sm" title={formatTimestamp(date, getUserLocale())}>
      {formatRelativeTime(date, getUserLocale())}
    </span>
  {:else}
    <span class="text-muted-foreground text-sm">-</span>
  {/if}
{/snippet}

<div class="flex flex-col gap-8">
  {#if !data.health}
    <p class="text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm">
      {data.error || m.settings_search_unavailable()}
    </p>
  {:else}
    {@const health = data.health}
    <SettingsCard>
      <SettingRow
        label={m.settings_search_summary_total()}
        hint={m.settings_search_summary_description()}
      >
        <span class="text-2xl font-semibold tabular-nums">
          {health.totalRows.toLocaleString(getUserLocale())}
        </span>
      </SettingRow>
      <SettingRow label={m.settings_search_summary_last_updated()}>
        {@render when(health.lastUpdatedAt)}
      </SettingRow>
      <SettingRow label={m.settings_search_summary_fts()}>
        {@render dot(
          health.ftsAvailable,
          health.ftsAvailable
            ? m.settings_search_summary_fts_on()
            : m.settings_search_summary_fts_off()
        )}
      </SettingRow>
      <SettingRow
        label={m.settings_search_reindex_title()}
        hint={m.settings_search_reindex_description()}
      >
        <Button variant="outline" class="self-start" onclick={reindex} disabled={reindexing}>
          {#if reindexing}
            <WakeLoader label={m.settings_search_reindex_running()} />
            {m.settings_search_reindex_running()}
          {:else}
            <RefreshCw />{m.settings_search_reindex_button()}
          {/if}
        </Button>
      </SettingRow>
    </SettingsCard>

    <SettingsSection
      title={m.settings_search_per_entity_title()}
      description={m.settings_search_per_entity_description()}
    >
      {#if entityRows.length === 0}
        <p class="text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm">
          {m.settings_search_per_entity_empty()}
        </p>
      {:else}
        <DataTable items={entityRows} columns={entityColumns}>
          {#snippet cellRenderer(item: (typeof entityRows)[number], column: { key: string })}
            {#if column.key === 'entityName'}
              <span class="block truncate font-medium">{item.entityName}</span>
            {:else if column.key === 'entityType'}
              <span class="text-muted-foreground">
                {item.entityType === 'collection'
                  ? m.settings_db_badge_collection()
                  : item.entityType === 'global'
                    ? m.globals_badge_global()
                    : item.entityType}
              </span>
            {:else if column.key === 'count'}
              <span class="text-sm tabular-nums">{item.count.toLocaleString(getUserLocale())}</span>
            {:else if column.key === 'lastUpdatedAt'}
              {@render when(item.lastUpdatedAt)}
            {:else if column.key === 'searchableInTemplate'}
              {@render dot(
                item.searchableInTemplate,
                item.searchableInTemplate
                  ? m.settings_search_public_yes()
                  : m.settings_search_public_no()
              )}
            {/if}
          {/snippet}
        </DataTable>
      {/if}
    </SettingsSection>

    {#if hasLocales}
      <SettingsSection
        title={m.settings_search_per_locale_title()}
        description={m.settings_search_per_locale_description()}
      >
        <DataTable items={localeRows} columns={localeColumns}>
          {#snippet cellRenderer(item: (typeof localeRows)[number], column: { key: string })}
            {#if column.key === 'locale'}
              <span class={['text-sm', item.locale ? 'font-mono' : 'text-muted-foreground']}>
                {item.locale ?? m.settings_search_locale_none()}
              </span>
            {:else if column.key === 'count'}
              <span class="text-sm tabular-nums">{item.count.toLocaleString(getUserLocale())}</span>
            {/if}
          {/snippet}
        </DataTable>
      </SettingsSection>
    {/if}
  {/if}
</div>
