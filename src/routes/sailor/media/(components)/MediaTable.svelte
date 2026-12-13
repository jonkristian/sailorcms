<script lang="ts">
  import TagChip from 'sailorcms/components/sailor/TagChip.svelte';
  import EmptyState from 'sailorcms/components/sailor/EmptyState.svelte';
  import type { MediaFile } from './media-file';
  import type { Snippet } from 'svelte';
  import Link from '@lucide/svelte/icons/link';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { m } from '$sailor/i18n';
  import { formatFileSize, type FileType } from 'sailorcms/core/files/file';
  import FileNameCell from 'sailorcms/components/sailor/files/FileNameCell.svelte';
  import { formatRelativeTime } from 'sailorcms/core/utils/date';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';
  import { getFileTypeLabel } from 'sailorcms/core/ui/file-type-badge';
  import DataTable from 'sailorcms/components/sailor/table/DataTable.svelte';
  import IconAction from 'sailorcms/components/sailor/editor/IconAction.svelte';

  type Row = MediaFile;

  /** Files as table rows, with the open one marked; a row opens its file. */
  let {
    files,
    selectedItems,
    currentId = null,
    dense = false,
    onSelect,
    onSelectAll,
    onOpen,
    onCopyLink,
    onDelete,
    footer
  }: {
    files: Row[];
    selectedItems: string[];
    currentId?: string | null;
    dense?: boolean;
    onSelect: (id: string, selected: boolean) => void;
    onSelectAll: (selected: boolean) => void;
    onOpen: (file: Row) => void;
    onCopyLink: (file: Row) => void;
    onDelete: (id: string) => void;
    footer?: Snippet;
  } = $props();

  const columns = [
    { key: 'name', label: m.media_col_name() },
    { key: 'type', label: m.media_col_type(), width: 110 },
    { key: 'size', label: m.media_col_size(), width: 100 },
    { key: 'tags', label: m.media_col_tags(), width: 200 },
    { key: 'author', label: m.media_col_author(), width: 160 },
    { key: 'created_at', label: m.media_col_created(), width: 130 }
  ];
</script>

<DataTable
  {columns}
  items={files}
  selectable
  {selectedItems}
  {onSelect}
  {onSelectAll}
  {dense}
  onRowClick={onOpen}
  {footer}
>
  {#snippet cellRenderer(item: Row, column: { key: string })}
    {#if column.key === 'name'}
      <FileNameCell file={item} {dense} current={item.id === currentId} checkAlt />
    {:else if column.key === 'type'}
      <span class="text-muted-foreground text-hint">{getFileTypeLabel(item.mime_type)}</span>
    {:else if column.key === 'size'}
      <span class="text-sm tabular-nums">{formatFileSize(item.size ?? 0)}</span>
    {:else if column.key === 'tags'}
      <span class="flex flex-wrap gap-1">
        {#each item.tags ?? [] as tag (tag.id)}
          <TagChip>{tag.name}</TagChip>
        {/each}
      </span>
    {:else if column.key === 'author'}
      <span class="truncate text-sm">{item.authorName || '-'}</span>
    {:else if column.key === 'created_at'}
      <span class="text-muted-foreground text-hint whitespace-nowrap">
        {formatRelativeTime(item.created_at, getUserLocale())}
      </span>
    {/if}
  {/snippet}
  {#snippet rowActions(item: Row)}
    <IconAction icon={Link} label={m.media_copy_link()} onclick={() => onCopyLink(item)} />
    <IconAction icon={Trash2} label={m.common_delete()} onclick={() => onDelete(item.id)} />
  {/snippet}
  {#snippet empty()}
    <EmptyState inline text={m.media_empty_no_files()} />
  {/snippet}
</DataTable>
