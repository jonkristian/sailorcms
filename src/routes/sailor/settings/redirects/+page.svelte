<script lang="ts">
  import EmptyState from 'sailorcms/components/sailor/EmptyState.svelte';
  import SettingsPage from 'sailorcms/components/sailor/settings/SettingsPage.svelte';
  import { page } from '$app/state';
  import { goto, refreshAll } from '$app/navigation';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import EyeOff from '@lucide/svelte/icons/eye-off';
  import Eye from '@lucide/svelte/icons/eye';
  import Pencil from '@lucide/svelte/icons/pencil';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import SearchField from 'sailorcms/components/sailor/SearchField.svelte';
  import SegmentedControl from 'sailorcms/components/sailor/SegmentedControl.svelte';
  import Pagination from 'sailorcms/components/sailor/Pagination.svelte';
  import DataTable from 'sailorcms/components/sailor/table/DataTable.svelte';
  import BulkActionsBar from 'sailorcms/components/sailor/table/BulkActionsBar.svelte';
  import IconAction from 'sailorcms/components/sailor/editor/IconAction.svelte';
  import DeleteDialog from 'sailorcms/components/sailor/dialogs/DeleteDialog.svelte';
  import { Badge } from 'sailorcms/components/ui/badge/index.js';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import * as Select from 'sailorcms/components/ui/select/index.js';
  import { useTableFilters } from 'sailorcms/composables/useTableFilters.svelte';
  import { useBulkSelection } from 'sailorcms/composables/useBulkSelection.svelte';
  import { formatTableDate } from 'sailorcms/core/utils/date';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';
  import { isExternal } from 'sailorcms/core/redirects/paths';
  import { toast } from 'sailorcms/core/ui/toast';
  import {
    deleteBrokenLinksCommand,
    deleteRedirectsCommand,
    ignoreBrokenLinks,
    redirectBrokenLinks,
    refreshSuggestions
  } from 'sailorcms/remote/redirects.remote';
  import { m } from '$sailor/i18n';
  import RedirectDialog, { type RedirectDraft } from './(components)/RedirectDialog.svelte';

  let { data } = $props();

  type Redirect = (typeof data.redirects)[number];
  type BrokenLink = (typeof data.brokenLinks)[number];

  const broken = $derived(data.tab === 'broken');
  const locale = getUserLocale();

  const tableFilters = useTableFilters({
    baseUrl: '/sailor/settings/redirects',
    config: { search: true }
  });

  /** The current URL with `changes` applied, back on the first page. */
  function hrefWith(changes: Record<string, string | null>): string {
    const url = new URL(page.url.href);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) url.searchParams.delete(key);
      else url.searchParams.set(key, value);
    }
    url.searchParams.delete('page');
    return `${url.pathname}${url.search}`;
  }

  const tabs = $derived([
    {
      value: 'redirects',
      label: m.redirects_tab_redirects(),
      href: hrefWith({ tab: null, show: null, suggestion: null })
    },
    {
      value: 'broken',
      label: data.openCount
        ? m.redirects_tab_broken_count({ count: data.openCount })
        : m.redirects_tab_broken(),
      href: hrefWith({ tab: 'broken' })
    }
  ]);

  const shows = $derived([
    { value: 'open', label: m.redirects_show_open(), href: hrefWith({ show: null }) },
    { value: 'ignored', label: m.redirects_show_ignored(), href: hrefWith({ show: 'ignored' }) }
  ]);

  const CONFIDENCE: Record<string, () => string> = {
    exact: m.redirects_confidence_exact,
    strong: m.redirects_confidence_strong,
    fuzzy: m.redirects_confidence_fuzzy,
    none: m.redirects_confidence_none
  };
  const suggestionFilters = ['all', 'exact', 'strong', 'fuzzy', 'none'];
  const suggestionLabel = (value: string) =>
    value === 'all' ? m.redirects_suggestions_all() : CONFIDENCE[value]();

  const items = $derived<{ id: string }[]>(broken ? data.brokenLinks : data.redirects);
  const selection = useBulkSelection(() => items);

  // The dialog: a fresh draft object each time it opens resets its form
  let dialogOpen = $state(false);
  let draft = $state<RedirectDraft>({ from: '', to: '', status: 301, active: true });

  function openDialog(next: Partial<RedirectDraft>) {
    draft = { from: '', to: '', status: 301, active: true, ...next };
    dialogOpen = true;
  }

  const editRedirect = (r: Redirect) =>
    openDialog({ id: r.id, from: r.from, to: r.to, status: r.status, active: r.active });

  const redirectLink = (link: BrokenLink) =>
    openDialog({ from: link.path, to: link.suggestion?.to ?? '' });

  async function done() {
    selection.clearSelection();
    await refreshAll();
  }

  // Deleting redirects asks first
  let deleting = $state<Redirect[]>([]);
  let deleteOpen = $state(false);
  let deleteBusy = $state(false);

  function askDelete(picked: Redirect[]) {
    if (!picked.length) return;
    deleting = picked;
    deleteOpen = true;
  }

  async function confirmDelete() {
    deleteBusy = true;
    try {
      const { deleted } = await deleteRedirectsCommand({ ids: deleting.map((r) => r.id) });
      toast.success(m.redirects_deleted({ count: deleted }));
      deleteOpen = false;
      await done();
    } finally {
      deleteBusy = false;
    }
  }

  async function setIgnored(ids: string[], ignored: boolean) {
    await ignoreBrokenLinks({ ids, ignored });
    toast.success(
      ignored
        ? m.redirects_ignored({ count: ids.length })
        : m.redirects_unignored({ count: ids.length })
    );
    await done();
  }

  async function dropBrokenLinks(ids: string[]) {
    await deleteBrokenLinksCommand({ ids });
    toast.success(m.redirects_broken_deleted({ count: ids.length }));
    await done();
  }

  async function redirectSelected(ids: string[]) {
    const { redirected } = await redirectBrokenLinks({ ids });
    if (redirected) toast.success(m.redirects_redirected_to_suggestions({ count: redirected }));
    else toast.error(m.redirects_no_suggestions_to_apply());
    await done();
  }

  let refreshing = $state(false);
  async function refresh() {
    refreshing = true;
    try {
      await refreshSuggestions();
      await refreshAll();
      toast.success(m.redirects_suggestions_refreshed());
    } finally {
      refreshing = false;
    }
  }

  const selected = () => [...selection.selectedItems];

  const bulkActions = $derived(
    !data.canEdit
      ? []
      : broken
        ? [
            {
              label: m.redirects_action_redirect_to_suggestion(),
              icon: ArrowRight,
              onClick: () => redirectSelected(selected())
            },
            data.ignored
              ? {
                  label: m.redirects_action_unignore(),
                  icon: Eye,
                  onClick: () => setIgnored(selected(), false)
                }
              : {
                  label: m.redirects_action_ignore(),
                  icon: EyeOff,
                  onClick: () => setIgnored(selected(), true)
                },
            {
              label: m.common_delete(),
              icon: Trash2,
              variant: 'destructive' as const,
              onClick: () => dropBrokenLinks(selected())
            }
          ]
        : [
            {
              label: m.common_delete(),
              icon: Trash2,
              variant: 'destructive' as const,
              onClick: () => {
                const ids = new Set(selection.selectedItems);
                askDelete(data.redirects.filter((r) => ids.has(r.id)));
              }
            }
          ]
  );

  const columns = $derived(
    broken
      ? [
          { key: 'path', label: m.redirects_col_path() },
          { key: 'suggestion', label: m.redirects_col_suggestion() },
          { key: 'hits', label: m.redirects_col_hits(), width: 120, align: 'right' as const }
        ]
      : [
          { key: 'from', label: m.redirects_col_from() },
          { key: 'to', label: m.redirects_col_to() },
          { key: 'status', label: m.redirects_col_status(), width: 96 },
          { key: 'hits', label: m.redirects_col_hits(), width: 120, align: 'right' as const }
        ]
  );

  const labels = $derived(
    broken
      ? { singular: m.redirects_broken_singular(), plural: m.redirects_broken_plural() }
      : { singular: m.redirects_singular(), plural: m.redirects_plural() }
  );
</script>

<svelte:head>
  <title>{m.redirects_title()} - Sailor CMS</title>
</svelte:head>

<SettingsPage
  showAddButton={data.canEdit}
  addLabel={m.redirects_new()}
  addButtonAction={() => openDialog({})}
>
  <div class="flex flex-col gap-4">
    <BulkActionsBar
      selectedCount={selection.selectedCount}
      totalCount={selection.totalCount}
      onClear={selection.clearSelection}
      {labels}
      actions={bulkActions}
    >
      <div class="w-full sm:w-auto sm:min-w-72">
        <SegmentedControl label={m.redirects_title()} options={tabs} value={data.tab} />
      </div>
      <SearchField
        bind:value={tableFilters.searchQuery}
        oninput={tableFilters.handleSearchInput}
        placeholder={m.filter_placeholder()}
        class="w-full sm:w-auto sm:max-w-72 sm:min-w-40 sm:flex-1"
      />
      {#if broken}
        <div class="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
          <div class="w-full sm:w-auto">
            <SegmentedControl
              label={m.redirects_show_label()}
              options={shows}
              value={data.ignored ? 'ignored' : 'open'}
            />
          </div>
          <Select.Root
            type="single"
            value={data.suggestion ?? 'all'}
            onValueChange={(value) =>
              goto(hrefWith({ suggestion: value === 'all' ? null : value }))}
          >
            <Select.Trigger class="w-full sm:w-44">
              {suggestionLabel(data.suggestion ?? 'all')}
            </Select.Trigger>
            <Select.Content>
              {#each suggestionFilters as value (value)}
                <Select.Item {value}>{suggestionLabel(value)}</Select.Item>
              {/each}
            </Select.Content>
          </Select.Root>
          {#if data.canEdit}
            <Button
              variant="outline"
              size="icon-lg"
              onclick={refresh}
              disabled={refreshing}
              title={m.redirects_refresh_suggestions()}
              aria-label={m.redirects_refresh_suggestions()}
            >
              <RefreshCw class={refreshing ? 'animate-spin' : ''} />
            </Button>
          {/if}
        </div>
      {/if}
    </BulkActionsBar>

    <DataTable
      {items}
      {columns}
      selectable={data.canEdit}
      selectedItems={selection.selectedItems}
      onSelect={selection.handleSelect}
      onSelectAll={selection.handleSelectAll}
      onRowClick={data.canEdit
        ? (item) => (broken ? redirectLink(item) : editRedirect(item))
        : undefined}
      footer={pagination}
    >
      {#snippet cellRenderer(item: any, column: { key: string })}
        {#if broken}
          {const link = $derived(item as BrokenLink)}
          {#if column.key === 'path'}
            <div class="flex min-w-0 flex-col gap-1">
              <span class="text-hint font-mono break-all whitespace-normal">{link.path}</span>
              {#if link.referrer}
                <span class="text-muted-foreground text-xs break-all whitespace-normal">
                  {m.redirects_from_referrer({ referrer: link.referrer })}
                </span>
              {/if}
            </div>
          {:else if column.key === 'hits'}
            {@render hits(link.hits, link.lastSeenAt)}
          {:else if column.key === 'suggestion'}
            {#if link.suggestion}
              <div class="flex min-w-0 flex-col gap-1">
                <div class="flex min-w-0 items-center gap-2">
                  <span class="truncate text-sm">
                    {link.suggestion.title ?? link.suggestion.to}
                  </span>
                  <Badge
                    variant={link.suggestion.confidence === 'fuzzy' ? 'outline' : 'secondary'}
                    class="shrink-0"
                  >
                    {CONFIDENCE[link.suggestion.confidence]()}
                  </Badge>
                </div>
                <span class="text-muted-foreground font-mono text-xs break-all whitespace-normal">
                  {link.suggestion.to}
                </span>
              </div>
            {:else}
              <span class="text-muted-foreground">–</span>
            {/if}
          {/if}
        {:else}
          {const redirect = $derived(item as Redirect)}
          {#if column.key === 'from'}
            <div
              class={[
                'flex min-w-0 items-center gap-2',
                { 'text-muted-foreground': !redirect.active }
              ]}
            >
              <span class="text-hint font-mono break-all whitespace-normal">{redirect.from}</span>
              {#if !redirect.active}
                <Badge variant="outline">{m.redirects_off()}</Badge>
              {/if}
              {#if redirect.source !== 'manual'}
                <Badge variant="secondary">
                  {redirect.source === 'auto'
                    ? m.redirects_source_auto()
                    : m.redirects_source_import()}
                </Badge>
              {/if}
            </div>
          {:else if column.key === 'to'}
            <div
              class={[
                'flex min-w-0 items-center gap-2',
                { 'text-muted-foreground': !redirect.active }
              ]}
            >
              <span class="text-hint font-mono break-all whitespace-normal">{redirect.to}</span>
              {#if isExternal(redirect.to)}
                <ExternalLink class="text-muted-foreground size-3.5 shrink-0" />
              {/if}
            </div>
          {:else if column.key === 'status'}
            <span class="text-hint font-mono">{redirect.status}</span>
          {:else if column.key === 'hits'}
            {@render hits(redirect.hits, redirect.lastHitAt)}
          {/if}
        {/if}
      {/snippet}
      {#snippet rowActions(item: any)}
        {#if data.canEdit}
          {#if broken}
            <IconAction
              icon={ArrowRight}
              label={m.redirects_action_redirect()}
              onclick={() => redirectLink(item)}
            />
            {#if item.ignored}
              <IconAction
                icon={Eye}
                label={m.redirects_action_unignore()}
                onclick={() => setIgnored([item.id], false)}
              />
            {:else}
              <IconAction
                icon={EyeOff}
                label={m.redirects_action_ignore()}
                onclick={() => setIgnored([item.id], true)}
              />
            {/if}
            <IconAction
              icon={Trash2}
              label={m.common_delete()}
              onclick={() => dropBrokenLinks([item.id])}
            />
          {:else}
            <IconAction
              icon={Pencil}
              label={m.table_action_edit()}
              onclick={() => editRedirect(item)}
            />
            <IconAction icon={Trash2} label={m.common_delete()} onclick={() => askDelete([item])} />
          {/if}
        {/if}
      {/snippet}
      {#snippet empty()}
        <EmptyState
          inline
          text={data.search
            ? m.table_no_results()
            : broken
              ? data.ignored
                ? m.redirects_empty_ignored()
                : m.redirects_empty_broken()
              : m.redirects_empty()}
        />
      {/snippet}
    </DataTable>
  </div>
</SettingsPage>

{#snippet hits(count: number, last: Date | null)}
  <div class="flex flex-col items-end">
    <span class="text-sm tabular-nums">{count}</span>
    {#if last}
      <span class="text-muted-foreground text-xs">{formatTableDate(last, locale)}</span>
    {/if}
  </div>
{/snippet}

{#snippet pagination()}
  <Pagination class="" {...data.pagination} useUrlNavigation showTotalItems showPageSizeSelector />
{/snippet}

<RedirectDialog bind:open={dialogOpen} {draft} statusCodes={data.statusCodes} onSaved={done} />

<DeleteDialog
  bind:open={deleteOpen}
  itemCount={deleting.length || 1}
  {labels}
  itemName={deleting.length === 1 ? deleting[0].from : ''}
  onConfirm={confirmDelete}
  isLoading={deleteBusy}
/>
