<script lang="ts">
  import { plainTitle } from 'sailorcms/core/content/display';
  import Page from 'sailorcms/components/sailor/Page.svelte';
  import DataTable from 'sailorcms/components/sailor/table/DataTable.svelte';
  import BulkActionsBar from 'sailorcms/components/sailor/table/BulkActionsBar.svelte';
  import { useBulkSelection } from 'sailorcms/composables/useBulkSelection.svelte';
  import { formatTableDate } from 'sailorcms/core/utils/date';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import Pagination from 'sailorcms/components/sailor/Pagination.svelte';
  import EditorEyebrow from 'sailorcms/components/sailor/editor/EditorEyebrow.svelte';
  import FileNameCell from 'sailorcms/components/sailor/files/FileNameCell.svelte';
  import { getFileTypeLabel } from 'sailorcms/core/ui/file-type-badge';
  import { formatFileSize } from 'sailorcms/core/files/file';
  import IconAction from 'sailorcms/components/sailor/editor/IconAction.svelte';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import DeleteDialog from 'sailorcms/components/sailor/dialogs/DeleteDialog.svelte';
  import { refreshAll } from '$app/navigation';
  import { toast } from 'sailorcms/core/ui/toast';
  import { pluralize } from 'sailorcms/utils/ui/text';
  import { m } from '$sailor/i18n';

  type Item = {
    id: string;
    title: string;
    deleted_at: any;
    deleted_by_name: string | null;
    /** Files only: what the shared file cell and the type and size columns show. */
    name?: string | null;
    mime_type?: string | null;
    size?: number | null;
    url?: string;
  };

  type Paging = {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };

  type Result = { success: boolean };

  /**
   * A recovery screen: the deleted items of one type, to restore or delete for
   * good. `restore` and `purge` act on one item; this does the asking, the
   * batching and the reporting.
   */
  let {
    title,
    description,
    pagination,
    titleColumnLabel = m.recovery_col_title(),
    labels = { singular: m.common_item_singular(), plural: m.common_item_plural() },
    items,
    canRestore,
    canPurge,
    files = false,
    restore,
    purge
  }: {
    title: string;
    description: string;
    pagination: Paging;
    titleColumnLabel?: string;
    labels?: { singular: string; plural: string };
    items: Item[];
    canRestore: boolean;
    canPurge: boolean;
    /** The items are files: shown as in the media library, with their type and size. */
    files?: boolean;
    restore: (id: string) => Promise<Result>;
    purge: (id: string) => Promise<Result>;
  } = $props();

  /** Run on each id; how many worked and how many didn't. */
  async function each(ids: string[], act: (id: string) => Promise<Result>) {
    const results = await Promise.all(ids.map((id) => act(id).catch(() => ({ success: false }))));
    const ok = results.filter((r) => r.success).length;
    return { ok, failed: results.length - ok };
  }

  const itemsLabel = (count: number) => pluralize(count, labels.singular, labels.plural);

  async function onRestore(ids: string[]) {
    if (!ids.length) return;
    const { ok, failed } = await each(ids, restore);
    if (ok && !failed) toast.success(m.toast_items_restored({ count: ok, items: itemsLabel(ok) }));
    else if (ok) toast.error(m.toast_restore_partial({ ok, failed }));
    else toast.error(m.toast_restore_failed());
    await refreshAll();
  }

  let purging = $state<Array<{ id: string; title: string }>>([]);
  let purgeOpen = $state(false);
  let purgeBusy = $state(false);

  function onPurge(picked: Array<{ id: string; title: string }>) {
    if (!picked.length) return;
    purging = picked;
    purgeOpen = true;
  }

  async function confirmPurge() {
    purgeBusy = true;
    try {
      const { ok, failed } = await each(
        purging.map((item) => item.id),
        purge
      );
      if (ok && !failed) {
        toast.success(m.toast_items_permanent_deleted({ count: ok, items: itemsLabel(ok) }));
      } else if (ok) toast.error(m.toast_delete_partial({ ok, failed }));
      else toast.error(m.toast_permanent_delete_failed());
      selection.clearSelection();
      await refreshAll();
      purgeOpen = false;
      purging = [];
    } finally {
      purgeBusy = false;
    }
  }

  // Recovery section is mounted under `/sailor/recovery/{collections,globals}/[slug]`
  // — opt into pathname-based selection reset so switching `[slug]` clears.
  const selection = useBulkSelection(() => items, { resetOnPathnameChange: true });

  type Column = { key: string; label: string; width?: number };
  const columns = $derived(
    (
      [
        { key: 'title', label: titleColumnLabel },
        files ? { key: 'type', label: m.media_col_type(), width: 110 } : null,
        files ? { key: 'size', label: m.media_col_size(), width: 100 } : null,
        { key: 'deleted_at', label: m.recovery_col_deleted_at(), width: 192 },
        { key: 'deleted_by_name', label: m.recovery_col_deleted_by(), width: 160 }
      ] as (Column | null)[]
    ).filter((c): c is Column => c !== null)
  );

  async function handleBulkRestore() {
    const ids = [...selection.selectedItems];
    await onRestore(ids);
    selection.clearSelection();
  }

  function handleBulkPurge() {
    const ids = new Set(selection.selectedItems);
    const picked = items.filter((i) => ids.has(i.id)).map((i) => ({ id: i.id, title: i.title }));
    onPurge(picked);
  }

  const actions = $derived([
    ...(canRestore
      ? [{ label: m.recovery_action_restore(), icon: RotateCcw, onClick: handleBulkRestore }]
      : []),
    ...(canPurge
      ? [
          {
            label: m.common_delete(),
            icon: Trash2,
            variant: 'destructive' as const,
            onClick: handleBulkPurge
          }
        ]
      : [])
  ]);
</script>

<Page>
  <Header
    back={{ label: m.recovery_back_button(), href: '/sailor/recovery' }}
    {title}
    {description}
    itemCount={pagination.totalItems}
    showCountBadge
  ></Header>

  <BulkActionsBar
    selectedCount={selection.selectedCount}
    totalCount={selection.totalCount}
    onClear={selection.clearSelection}
    {labels}
    {actions}
  />

  <DataTable
    {items}
    {columns}
    selectable={true}
    selectedItems={selection.selectedItems}
    onSelect={selection.handleSelect}
    onSelectAll={selection.handleSelectAll}
  >
    {#snippet cellRenderer(item: Item, column: { key: string })}
      {#if column.key === 'title' && files}
        <!-- Shown as it was in the library, not as a deleted tile -->
        <FileNameCell file={{ ...item, deleted_at: null }} />
      {:else if column.key === 'title'}
        <span class="font-medium">{plainTitle(item.title) || item.id}</span>
      {:else if column.key === 'type'}
        <span class="text-muted-foreground text-hint">{getFileTypeLabel(item.mime_type)}</span>
      {:else if column.key === 'size'}
        <span class="text-sm tabular-nums">{formatFileSize(item.size ?? 0)}</span>
      {:else if column.key === 'deleted_at'}
        <span class="text-muted-foreground text-hint whitespace-nowrap">
          {formatTableDate(item.deleted_at, getUserLocale())}
        </span>
      {:else if column.key === 'deleted_by_name'}
        {item.deleted_by_name || '-'}
      {/if}
    {/snippet}
    {#snippet rowActions(item: Item)}
      {#if canRestore}
        <IconAction
          icon={RotateCcw}
          label={m.recovery_action_restore()}
          onclick={() => onRestore([item.id])}
        />
      {/if}
      {#if canPurge}
        <IconAction
          icon={Trash2}
          label={m.common_delete()}
          onclick={() => onPurge([{ id: item.id, title: item.title }])}
        />
      {/if}
    {/snippet}
    {#snippet footer()}
      <Pagination class="" {...pagination} useUrlNavigation showTotalItems showPageSizeSelector />
    {/snippet}
  </DataTable>
</Page>

<DeleteDialog
  bind:open={purgeOpen}
  itemCount={purging.length || 1}
  {labels}
  itemName={purging.length === 1 ? purging[0].title : ''}
  onConfirm={confirmPurge}
  isLoading={purgeBusy}
  permanent
/>
