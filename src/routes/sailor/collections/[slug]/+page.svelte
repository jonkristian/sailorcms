<script lang="ts">
  import { Badge } from 'sailorcms/components/ui/badge/index.js';
  import { getHomePage } from 'sailorcms/remote/collections.remote.js';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { toast, toastResult } from 'sailorcms/core/ui/toast';
  import type { PageData } from './$types';
  import { untrack } from 'svelte';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import { FoldState, parentIds } from 'sailorcms/components/sailor/fold-state.svelte';
  import Pagination from 'sailorcms/components/sailor/Pagination.svelte';
  import DeleteDialog from 'sailorcms/components/sailor/dialogs/DeleteDialog.svelte';
  import DataTable from 'sailorcms/components/sailor/table/DataTable.svelte';
  import BulkActionsBar from 'sailorcms/components/sailor/table/BulkActionsBar.svelte';
  import FilterBar from 'sailorcms/components/sailor/table/FilterBar.svelte';
  import RelationFilter from 'sailorcms/components/sailor/table/RelationFilter.svelte';
  import { m } from '$sailor/i18n';
  import { generateUUID } from 'sailorcms/core/utils/common';
  import { refreshAll } from '$app/navigation';
  import FileText from '@lucide/svelte/icons/file-text';
  import Copy from '@lucide/svelte/icons/copy';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import Pencil from '@lucide/svelte/icons/pencil';
  import UserRoundPen from '@lucide/svelte/icons/user-round-pen';
  import Send from '@lucide/svelte/icons/send';
  import EyeOff from '@lucide/svelte/icons/eye-off';
  import List from '@lucide/svelte/icons/list';
  import ListTree from '@lucide/svelte/icons/list-tree';
  import StatusDot from 'sailorcms/components/sailor/StatusDot.svelte';
  import UserAvatar from 'sailorcms/components/sailor/UserAvatar.svelte';
  import IconAction from 'sailorcms/components/sailor/editor/IconAction.svelte';
  import { isPower } from 'sailorcms/components/sailor/editor/editor-layout.svelte';
  import { languageName } from 'sailorcms/core/ui/language-name';
  import LanguageMenu from 'sailorcms/components/sailor/editor/LanguageMenu.svelte';
  import { useBulkSelection } from 'sailorcms/composables/useBulkSelection.svelte';
  import { useTableFilters } from 'sailorcms/composables/useTableFilters.svelte';
  import { formatRelativeTime } from 'sailorcms/core/utils/date';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';
  import { getStatusBadge } from 'sailorcms/core/ui/status-badge';
  import { withParams } from 'sailorcms/core/ui/url-params';
  import { pluralize } from 'sailorcms/utils/ui/text';
  import * as Select from 'sailorcms/components/ui/select/index.js';
  import SelectDialog from 'sailorcms/components/sailor/dialogs/SelectDialog.svelte';
  import {
    cloneCollectionItems,
    deleteCollectionItems,
    updateCollectionItemsAuthor,
    updateCollectionItemsStatus,
    updateCollectionItemsSort,
    updateCollectionItemNesting
  } from '../data.remote.js';

  const { data }: { data: PageData } = $props();

  let items = $derived(data.items);

  // Use server-provided pagination data
  let pagination = $derived(data.pagination);

  const dense = $derived(isPower());

  // Status views: every status the collection has, one click each, with counts
  const statuses = $derived<string[]>(
    ((data.collectionType.fields as any)?.status?.options ?? []).map((o: any) =>
      typeof o === 'string' ? o : o.value
    )
  );
  const currentStatus = $derived(page.url.searchParams.get('status') ?? '');
  const untranslatedView = $derived(page.url.searchParams.get('view') === 'untranslated');
  const allCount = $derived(Object.values(data.statusCounts ?? {}).reduce((sum, n) => sum + n, 0));

  /** The list URL for a view, with any other view dropped. */
  function viewHref(params: Record<string, string>) {
    return withParams(page.url, { status: null, view: null, ...params });
  }

  type View = {
    key: string;
    label: string;
    count: number;
    href: string;
    current: boolean;
    /** Counted as something to fix rather than a plain filter. */
    alert?: boolean;
  };
  const views = $derived<View[]>([
    {
      key: 'all',
      label: m.collections_view_all(),
      count: allCount,
      href: viewHref({}),
      current: !currentStatus && !untranslatedView
    },
    ...statuses.map((status) => ({
      key: status,
      label: getStatusBadge(status).label,
      count: data.statusCounts?.[status] ?? 0,
      href: viewHref({ status }),
      current: currentStatus === status && !untranslatedView
    })),
    // Items still to translate, for collections in more than one language
    ...(data.locales?.length > 1
      ? [
          {
            key: 'untranslated',
            label: m.collections_view_untranslated(),
            count: data.untranslatedCount ?? 0,
            href: viewHref({ view: 'untranslated' }),
            current: untranslatedView,
            alert: true
          }
        ]
      : [])
  ]);

  // A nesting collection shows its tree, or a flat list to sort and scan
  const nestable = $derived(!!data.collectionType.options?.nestable);
  const flat = $derived(page.url.searchParams.get('layout') === 'list');
  // Which parents of the tree are open, remembered per collection; rebuilt only when
  // the collection changes, not on every reload of its rows
  const slug = $derived(data.collectionType.slug);
  const fold = $derived.by(() => {
    const key = `collection_${slug}`;
    return untrack(() => new FoldState({ key, startOpen: false, ids: () => parentIds(items) }));
  });
  const tree = $derived(nestable && !flat);

  // The home page's row gets a badge, in collections that can hold it
  const home = getHomePage();
  const homeId = $derived(
    home.current?.collectionSlug === data.collectionType.slug ? home.current.itemId : null
  );
  const layoutHref = (list: boolean) => withParams(page.url, { layout: list ? 'list' : null });

  // Languages column, for collections in more than one language
  const languages = $derived<string[]>(data.locales?.length > 1 ? data.locales : []);

  // Use composables for selection and delete functionality. SvelteKit reuses
  // this page component across `[slug]` changes, so without an explicit
  // reset the previous slug's selected IDs would persist against the new
  // list. `resetOnPathnameChange` clears selection on slug transitions.
  const selection = useBulkSelection(() => items, { resetOnPathnameChange: true });

  // Custom delete handler for collections (using form actions)
  let deleteDialogOpen = $state(false);
  let deleteDialogLoading = $state(false);
  let pendingDeleteItems: { ids: string[]; count: number } = $state({ ids: [], count: 0 });

  function initiateBulkDelete(selectedIds: string[]) {
    if (selectedIds.length === 0) return;
    pendingDeleteItems = { ids: selectedIds, count: selectedIds.length };
    deleteDialogOpen = true;
  }

  async function executeBulkDelete() {
    deleteDialogLoading = true;
    try {
      const result = await deleteCollectionItems({
        collectionSlug: data.collectionType.slug,
        itemIds: pendingDeleteItems.ids
      });

      if (toastResult(result, m.toast_items_deleted, m.toast_items_delete_failed)) {
        await refreshAll();
        selection.clearSelection();
        deleteDialogOpen = false;
      }
    } catch (error) {
      toast.error(m.toast_items_delete_failed());
    } finally {
      deleteDialogLoading = false;
    }
  }

  // Set up filters with search and sort
  const sortOptions = $derived(
    data.collectionType.options?.sortable
      ? [
          { label: m.collections_sort_sorted(), value: 'sort' },
          { label: m.collections_sort_title(), value: 'title' },
          { label: m.collections_sort_status(), value: 'status' },
          { label: m.collections_sort_updated(), value: 'updated_at' },
          { label: m.collections_sort_created(), value: 'created_at' }
        ]
      : [
          { label: m.collections_sort_title(), value: 'title' },
          { label: m.collections_sort_status(), value: 'status' },
          { label: m.collections_sort_updated(), value: 'updated_at' },
          { label: m.collections_sort_created(), value: 'created_at' }
        ]
  );

  const tableFilters = useTableFilters({
    baseUrl: () => `/sailor/collections/${data.collectionType.slug}`,
    config: {
      search: true,
      sort: {
        options: () => allSortOptions,
        defaultSort: () => (data.collectionType.options?.sortable ? 'sort' : 'updated_at'),
        defaultOrder: () => (data.collectionType.options?.sortable ? 'asc' : 'desc')
      }
    },
    debounceMs: 600
  });

  /**
   * Whether anything is narrowing the list.
   *
   * `hasActiveFilters` only knows about the filters the composable owns; the
   * relation filter lives in the URL, so it has to be checked separately.
   */
  const isFiltered = $derived(
    tableFilters.hasActiveFilters ||
      page.url.searchParams.has('relation') ||
      page.url.searchParams.has('status') ||
      page.url.searchParams.has('view')
  );

  /** Drop every filter at once, the relation one included, by going to the bare list URL. */
  function clearFilters() {
    goto(`/sailor/collections/${data.collectionType.slug}`, { reset: false });
  }

  let authorDialogOpen = $state(false);
  let authorOptions: Array<{ label: string; value: string }> = $state([]);
  let selectedAuthorId = $state('');

  async function openAuthorDialog() {
    // Load users list on demand
    try {
      const { getUsers } = await import('sailorcms/remote/users.remote.js');
      const result = await getUsers({});
      if (result.success) {
        authorOptions = result.users.map((u: any) => ({
          label: u.name || u.email || u.id,
          value: u.id
        }));
        authorDialogOpen = true;
      }
    } catch (e) {
      // ignore
    }
  }

  // Template fields marked `showInTable`, inserted after the title. Unlike the
  // globals table — which replaces its defaults entirely — a collection's
  // status/author/date columns stay, since they are what the list is for.
  //
  // A many-to-many is sortable even though it is not a column on the row: the
  // loader orders it through a correlated subquery on the junction. The other
  // `showInTable` types (reverse, array, file) have no such ordering and stay
  // off — a header that sorts by nothing is worse than one that does not sort.
  const extraColumns = $derived(
    Object.entries((data.collectionType.fields ?? {}) as Record<string, any>)
      .filter(([, field]) => field?.showInTable === true)
      .sort(([, a], [, b]) => (a?.order ?? 99) - (b?.order ?? 99))
      .map(([key, field]) => ({
        key,
        label: field?.label || field?.title || key,
        sortable: field?.type === 'relation' && field?.relation?.type === 'many-to-many',
        width: 200
      }))
  );

  // Sortable relation columns belong in the dropdown too, or clicking one of
  // their headers leaves the control reading "Unknown" — the sort is active but
  // has no entry to name it.
  const allSortOptions = $derived([
    ...sortOptions,
    ...extraColumns
      .filter((column) => column.sortable)
      .map((column) => ({ label: column.label, value: column.key }))
  ]);

  // Column definitions with sorting and fixed widths
  const columns = $derived([
    { key: 'title', label: m.collections_col_title(), sortable: true, width: 300 },
    ...extraColumns,
    ...(languages.length
      ? [{ key: 'locales', label: m.collections_col_languages(), width: 130 }]
      : []),
    { key: 'status', label: m.collections_col_status(), sortable: true, width: 130 },
    { key: 'author', label: m.collections_col_author(), sortable: true, width: 180 },
    { key: 'updated_at', label: m.collections_col_edited(), sortable: true, width: 130 }
  ]);

  // Items open in the language the list shows
  const itemHref = (id: string) =>
    `/sailor/collections/${data.collectionType.slug}/${id}` +
    (languages.length && data.currentLocale ? `?locale=${data.currentLocale}` : '');

  function handleEdit(id: string) {
    goto(itemHref(id));
  }

  async function handleReorder(newItems: any[]) {
    try {
      const updates = newItems.map((item, index) => ({
        id: item.id,
        sort: index + 1
      }));

      const result = await updateCollectionItemsSort({
        collectionSlug: data.collectionType.slug,
        updates
      });

      if (result.success) {
        await refreshAll();
      } else {
        toast.error(result.error || m.toast_sort_order_update_failed(), {
          id: 'collection-reorder'
        });
      }
    } catch (error) {
      toast.error(m.toast_sort_order_update_failed(), { id: 'collection-reorder' });
    }
  }

  async function handleNestChange(draggedId: string, newParentId: string | null, newIndex: number) {
    try {
      const result = await updateCollectionItemNesting({
        collectionSlug: data.collectionType.slug,
        itemId: draggedId,
        parentId: newParentId,
        newIndex
      });

      if (
        toastResult(result, m.toast_item_moved, m.toast_nesting_update_failed, {
          id: 'collection-nest'
        })
      ) {
        await refreshAll();
      }
    } catch (error) {
      toast.error(m.toast_nesting_update_failed(), { id: 'collection-nest' });
    }
  }

  // Handle add new item
  function handleAddNew() {
    const newId = generateUUID();
    goto(`/sailor/collections/${data.collectionType.slug}/${newId}`);
  }

  // Publish or unpublish the selection
  const publishing = $derived(statuses.includes('draft') && statuses.includes('published'));
  async function setStatus(status: string) {
    try {
      const result = await updateCollectionItemsStatus({
        collectionSlug: data.collectionType.slug,
        itemIds: selection.selectedItems,
        status,
        locale: data.currentLocale ?? undefined
      });
      if (
        toastResult(
          result,
          status === 'published' ? m.save_toast_published : m.save_toast_unpublished,
          m.collections_status_failed
        )
      ) {
        await refreshAll();
        selection.clearSelection();
      }
    } catch {
      toast.error(m.collections_status_failed());
    }
  }

  // Duplicate the given items, or the selection
  async function duplicate(itemIds = selection.selectedItems) {
    if (itemIds.length === 0) return;

    try {
      const result = await cloneCollectionItems({
        collectionSlug: data.collectionType.slug,
        itemIds
      });

      if (toastResult(result, m.toast_items_cloned, m.toast_items_clone_failed)) {
        await refreshAll();
        selection.clearSelection();
      }
    } catch (error) {
      toast.error(m.toast_items_clone_failed());
    }
  }
</script>

<svelte:head>
  <title>{data.collectionType.name.plural} - Sailor CMS</title>
</svelte:head>

{#key data.collectionType.slug}
  <div class="container mx-auto flex flex-col gap-4 px-6 pb-10">
    <Header
      title={data.collectionType.name.plural}
      description={data.collectionType.description}
      showAddButton={true}
      addButtonAction={handleAddNew}
      compact={dense}
      showExpandCollapseButton={tree && fold.any}
      expanded={fold.allOpen}
      expandCollapseAction={(open) => fold.setAll(open)}
    >
      {#snippet eyebrow()}
        <span class="text-muted-foreground flex items-center gap-2 text-sm">
          {pagination.totalItems}
          {pluralize(
            pagination.totalItems,
            data.collectionType.name.singular,
            data.collectionType.name.plural
          ).toLowerCase()}
          {#if languages.length > 1 && data.currentLocale}
            <span aria-hidden="true">/</span>
            <LanguageMenu locales={languages} current={data.currentLocale} />
          {/if}
        </span>
      {/snippet}
    </Header>

    <!-- Status views: the common filters, one click each -->
    {#if statuses.length > 1}
      <nav class="flex flex-wrap items-center gap-x-1 border-b" aria-label={m.collections_views()}>
        {#each views as view (view.key)}
          <a
            href={view.href}
            aria-current={view.current ? 'page' : undefined}
            class="text-muted-foreground hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:text-foreground -mb-px flex items-center gap-1.5 border-b-2 border-transparent px-3 pb-2.5 text-sm font-semibold"
          >
            {view.label}
            <span
              class={[
                'rounded-full px-1.5 text-xs font-semibold',
                view.alert && view.count
                  ? 'bg-warning/15 text-warning'
                  : 'bg-muted text-muted-foreground'
              ]}
            >
              {view.count}
            </span>
          </a>
        {/each}
      </nav>
    {/if}

    <!-- Shown while filtered even with no rows: the controls are the only way
         to clear a filter, so hiding them here strands the user. -->
    {#if items.length > 0 || isFiltered}
      <BulkActionsBar
        selectedCount={selection.selectedCount}
        totalCount={selection.totalCount}
        labels={{
          singular: data.collectionType.name.singular.toLowerCase(),
          plural: data.collectionType.name.plural.toLowerCase()
        }}
        onClear={selection.clearSelection}
        actions={[
          {
            label: m.collections_action_change_author(),
            icon: UserRoundPen,
            onClick: openAuthorDialog
          },
          ...(publishing
            ? [
                { label: m.save_publish(), icon: Send, onClick: () => setStatus('published') },
                {
                  label: m.save_unpublish(),
                  icon: EyeOff,
                  onClick: () => setStatus('draft')
                }
              ]
            : []),
          { label: m.collections_action_duplicate(), icon: Copy, onClick: () => duplicate() },
          {
            label: m.common_delete(),
            icon: Trash2,
            variant: 'destructive',
            onClick: () => initiateBulkDelete(selection.selectedItems)
          }
        ]}
      >
        {#snippet filters()}
          <FilterBar config={{ search: true }} {tableFilters} />

          <!-- Filter by a many-to-many relation, e.g. products in a category. -->
          <RelationFilter
            fields={data.collectionType.fields ?? {}}
            slug={data.collectionType.slug}
          />

          <div class="ml-auto flex items-center gap-2">
            <span class="text-muted-foreground text-sm">{m.collections_sort_label()}</span>
            <Select.Root
              type="single"
              value={tableFilters.sortBy}
              onValueChange={(value) => {
                if (value) {
                  const newOrder = value === 'sort' ? 'asc' : 'desc';
                  tableFilters.handleSort(value, newOrder);
                }
              }}
            >
              <Select.Trigger>
                {allSortOptions.find((o) => o.value === tableFilters.sortBy)?.label ||
                  m.common_unknown()}
              </Select.Trigger>
              <Select.Content>
                {#each allSortOptions as option (option.value)}
                  <Select.Item value={option.value}>{option.label}</Select.Item>
                {/each}
              </Select.Content>
            </Select.Root>
            {#if nestable}
              <nav class="bg-muted flex rounded-lg p-0.5" aria-label={m.collections_layout()}>
                {#each [{ list: false, icon: ListTree, label: m.collections_layout_tree() }, { list: true, icon: List, label: m.collections_layout_list() }] as option (option.label)}
                  <a
                    href={layoutHref(option.list)}
                    aria-current={flat === option.list ? 'page' : undefined}
                    aria-label={option.label}
                    title={option.label}
                    class="text-muted-foreground hover:text-foreground aria-[current=page]:bg-background aria-[current=page]:text-foreground flex size-8 items-center justify-center rounded-md aria-[current=page]:shadow-sm"
                  >
                    <option.icon class="size-4" />
                  </a>
                {/each}
              </nav>
            {/if}
          </div>
        {/snippet}
      </BulkActionsBar>
    {/if}

    {#if items.length > 0}
      <DataTable
        {items}
        {columns}
        {dense}
        sortable={data.collectionType.options?.sortable &&
          tableFilters.sortBy === 'sort' &&
          !(nestable && flat)}
        nestable={tree}
        {fold}
        selectable={true}
        selectedItems={selection.selectedItems}
        onSelect={selection.handleSelect}
        onSelectAll={selection.handleSelectAll}
        onReorder={handleReorder}
        onNestChange={handleNestChange}
        sortBy={tableFilters.sortBy}
        sortOrder={tableFilters.sortOrder}
        onColumnSort={tableFilters.handleColumnSort}
      >
        {#snippet cellRenderer(item: any, column: any)}
          {#if column.key === 'title'}
            <span class="flex min-w-0 items-center gap-2">
              <a
                href={itemHref(item.id)}
                class="hover:text-primary block truncate font-medium"
                title={item.title || item.name || item.id}
              >
                {item.title || item.name || item.id}
              </a>
              {#if item.isFallback && data.currentLocale}
                <span class="text-warning shrink-0 text-xs">
                  {m.collections_language_missing({ language: languageName(data.currentLocale) })}
                </span>
              {/if}
              {#if homeId === item.id}
                <Badge variant="secondary" class="shrink-0">{m.editor_home_label()}</Badge>
              {/if}
            </span>
            {#if !dense && item.slug}
              <span class="text-muted-foreground block truncate text-xs">/{item.slug}</span>
            {/if}
          {:else if column.key === 'locales'}
            <span class="flex gap-1 text-[11px] font-bold">
              {#each languages as code (code)}
                {@const done = item.locales?.includes(code)}
                <span
                  class={[
                    'rounded px-1.5 py-0.5',
                    done ? 'bg-muted' : 'border-warning text-warning border border-dashed'
                  ]}
                  title={done
                    ? languageName(code)
                    : m.collections_language_missing({ language: languageName(code) })}
                >
                  {code.split('-')[0].toUpperCase()}
                </span>
              {/each}
            </span>
          {:else if column.key === 'status'}
            <span class="whitespace-nowrap"><StatusDot status={item.status} /></span>
          {:else if column.key === 'author'}
            {@const author = item.author_name || item.author_email}
            {#if author}
              <span class="flex min-w-0 items-center gap-2">
                <UserAvatar name={author} class="size-6 text-[10px]" />
                <span class="truncate">{author}</span>
              </span>
            {:else}
              <span class="text-muted-foreground">{m.common_unknown()}</span>
            {/if}
          {:else if column.key === 'updated_at' || column.key === 'created_at'}
            <span class="text-muted-foreground whitespace-nowrap">
              {formatRelativeTime(item[column.key], getUserLocale())}
            </span>
          {:else if Array.isArray(item[column.key])}
            <!-- Relation and other multi-value fields arrive as objects. -->
            <span
              class="block w-full truncate"
              title={item[column.key]
                .map((entry: any) => (entry && typeof entry === 'object' ? entry.title : entry))
                .filter(Boolean)
                .join(', ')}
            >
              {item[column.key]
                .map((entry: any) => (entry && typeof entry === 'object' ? entry.title : entry))
                .filter(Boolean)
                .join(', ') || '-'}
            </span>
          {:else}
            {item[column.key] || '-'}
          {/if}
        {/snippet}
        {#snippet rowActions(item: any)}
          <IconAction
            icon={Pencil}
            label={m.table_action_edit()}
            onclick={() => handleEdit(item.id)}
          />
          <IconAction
            icon={Copy}
            label={m.collections_action_duplicate()}
            onclick={() => duplicate([item.id])}
          />
          <IconAction
            icon={Trash2}
            label={m.common_delete()}
            onclick={() => initiateBulkDelete([item.id])}
          />
        {/snippet}
        {#snippet footer()}
          <Pagination
            class=""
            page={data.pagination.page}
            pageSize={data.pagination.pageSize}
            totalItems={data.pagination.totalItems}
            totalPages={data.pagination.totalPages}
            hasNextPage={data.pagination.hasNextPage}
            hasPreviousPage={data.pagination.hasPreviousPage}
            useUrlNavigation={true}
            showTotalItems={true}
            showPageSizeSelector={true}
          />
        {/snippet}
      </DataTable>
    {:else}
      <div class="bg-card ring-border rounded-xl p-8 text-center ring-1">
        <FileText class="text-muted-foreground mx-auto my-2 size-6" />
        {#if isFiltered}
          <h3 class="text-lg font-medium">
            {m.collections_empty_filtered_title({
              plural: data.collectionType.name.plural.toLowerCase()
            })}
          </h3>
          <p class="text-muted-foreground mt-1">
            {m.collections_empty_filtered_text()}
          </p>
          <Button variant="outline" class="mt-4" onclick={clearFilters}>
            {m.filter_clear_filters()}
          </Button>
        {:else}
          <h3 class="text-lg font-medium">
            {m.collections_empty_title({
              plural: data.collectionType.name.plural.toLowerCase()
            })}
          </h3>
          <p class="text-muted-foreground mt-1">
            {m.collections_empty_text({
              singular: data.collectionType.name.singular.toLowerCase()
            })}
          </p>
        {/if}
      </div>
    {/if}

    <!-- Delete Confirmation Dialog -->
    <DeleteDialog
      bind:open={deleteDialogOpen}
      itemCount={pendingDeleteItems.count}
      labels={{
        singular: data.collectionType.name.singular.toLowerCase(),
        plural: data.collectionType.name.plural.toLowerCase()
      }}
      onConfirm={executeBulkDelete}
      isLoading={deleteDialogLoading}
    />

    <!-- Change Author Dialog -->
    <SelectDialog
      bind:open={authorDialogOpen}
      title={m.collections_change_author_dialog_title()}
      description={m.collections_change_author_dialog_description()}
      confirmLabel={m.common_apply()}
      cancelLabel={m.common_cancel()}
      items={authorOptions}
      bind:selected={selectedAuthorId}
      onConfirm={async (authorId: string) => {
        try {
          const result = await updateCollectionItemsAuthor({
            collectionSlug: data.collectionType.slug,
            itemIds: selection.selectedItems,
            authorId
          });

          if (toastResult(result, m.toast_author_updated, m.toast_author_update_failed)) {
            await refreshAll();
            selection.clearSelection();
          }
        } catch (error) {
          toast.error(m.toast_author_update_failed());
        }
      }}
    />
  </div>
{/key}
