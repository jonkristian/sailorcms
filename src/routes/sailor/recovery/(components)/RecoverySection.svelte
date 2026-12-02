<script lang="ts">
  import DataTable from 'sailorcms/components/sailor/table/DataTable.svelte';
  import BulkActionsBar from 'sailorcms/components/sailor/table/BulkActionsBar.svelte';
  import { useBulkSelection } from 'sailorcms/composables/useBulkSelection.svelte';
  import { formatTableDate } from 'sailorcms/core/utils/date';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import Pagination from 'sailorcms/components/sailor/Pagination.svelte';
  import EditorEyebrow from 'sailorcms/components/sailor/editor/EditorEyebrow.svelte';
  import FileWithControls from 'sailorcms/components/sailor/FileWithControls.svelte';
  import IconAction from 'sailorcms/components/sailor/editor/IconAction.svelte';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { m } from '$sailor/i18n';

  type Item = {
    id: string;
    title: string;
    deleted_at: any;
    deleted_by_name: string | null;
    mime_type?: string | null;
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

  /** A recovery screen: the deleted items of one type, to restore or delete for good. */
  let {
    title,
    description,
    pagination,
    titleColumnLabel = m.recovery_col_title(),
    labels = { singular: 'item', plural: 'items' },
    items,
    canRestore,
    canPurge,
    showPreview = false,
    onRestore,
    onPurge
  }: {
    title: string;
    description: string;
    pagination: Paging;
    titleColumnLabel?: string;
    labels?: { singular: string; plural: string };
    items: Item[];
    canRestore: boolean;
    canPurge: boolean;
    showPreview?: boolean;
    onRestore: (ids: string[]) => Promise<void> | void;
    onPurge: (items: Array<{ id: string; title: string }>) => void;
  } = $props();

  // Recovery section is mounted under `/sailor/recovery/{collections,globals}/[slug]`
  // — opt into pathname-based selection reset so switching `[slug]` clears.
  const selection = useBulkSelection(() => items, { resetOnPathnameChange: true });

  const columns = $derived(
    [
      showPreview ? { key: 'preview', label: '', width: 80 } : null,
      { key: 'title', label: titleColumnLabel },
      { key: 'deleted_at', label: m.recovery_col_deleted_at(), width: 192 },
      { key: 'deleted_by_name', label: m.recovery_col_deleted_by(), width: 160 }
    ].filter((c): c is { key: string; label: string; width?: number } => c !== null)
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

<div class="container mx-auto flex flex-col gap-4 px-6 pb-10">
  <Header {title} {description} itemCount={pagination.totalItems} showCountBadge>
    {#snippet eyebrow()}
      <EditorEyebrow back={{ label: m.recovery_back_button(), href: '/sailor/recovery' }} />
    {/snippet}
  </Header>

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
      {#if column.key === 'preview'}
        <div class="h-16 w-16 shrink-0 overflow-hidden">
          <FileWithControls
            src={item.mime_type?.startsWith('image/') ? (item.url ?? '') : ''}
            alt={item.title}
            filename={item.title}
            mimeType={item.mime_type ?? ''}
            aspectRatio="aspect-square"
            controls={[]}
            showFilename={false}
          />
        </div>
      {:else if column.key === 'title'}
        <span class="font-medium">{item.title || item.id}</span>
      {:else if column.key === 'deleted_at'}
        {formatTableDate(item.deleted_at, getUserLocale())}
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
</div>
