<script lang="ts">
  import { confirm } from 'sailorcms/core/ui/confirm.svelte';
  import { untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { goto, refreshAll, afterNavigate } from '$app/navigation';
  import { page } from '$app/state';
  import Upload from '@lucide/svelte/icons/upload';
  import UploadCloud from '@lucide/svelte/icons/cloud-upload';
  import Search from '@lucide/svelte/icons/search';
  import LayoutGrid from '@lucide/svelte/icons/layout-grid';
  import Table2 from '@lucide/svelte/icons/table-2';
  import TagIcon from '@lucide/svelte/icons/tag';
  import Download from '@lucide/svelte/icons/download';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { m } from '$sailor/i18n';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import * as Dialog from 'sailorcms/components/ui/dialog/index.js';
  import * as Select from 'sailorcms/components/ui/select/index.js';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import Pagination from 'sailorcms/components/sailor/Pagination.svelte';
  import MediaEditModal from 'sailorcms/components/sailor/MediaEditModal.svelte';
  import DeleteDialog from 'sailorcms/components/sailor/dialogs/DeleteDialog.svelte';
  import BulkActionsBar from 'sailorcms/components/sailor/table/BulkActionsBar.svelte';
  import TagsInput from 'sailorcms/components/sailor/fields/TagsInput.svelte';
  import FileUploadProgress from 'sailorcms/components/sailor/FileUploadProgress.svelte';
  import { UploadTracker } from 'sailorcms/components/sailor/files/upload-tracker.svelte';
  import { isPower } from 'sailorcms/components/sailor/editor/editor-layout.svelte';
  import { useBulkSelection } from 'sailorcms/composables/useBulkSelection.svelte';
  import { formatFileSize } from 'sailorcms/core/files/file';
  import { toast, toastResult } from 'sailorcms/core/ui/toast';
  import { withParams } from 'sailorcms/core/ui/url-params';
  import { pluralize } from 'sailorcms/utils/ui/text';
  import type { Tag } from 'sailorcms/core/types/tag';
  import {
    deleteFiles,
    updateFilesTags,
    getFile as getFileById
  } from 'sailorcms/remote/files.remote.js';
  import MediaFilters from './(components)/MediaFilters.svelte';
  import MediaGrid from './(components)/MediaGrid.svelte';
  import MediaTable from './(components)/MediaTable.svelte';
  import type { MediaFile } from './(components)/media-file';
  import FileDetails from './(components)/FileDetails.svelte';

  let { data } = $props();

  const files = $derived(data.files as MediaFile[]);
  const pagination = $derived(data.pagination);
  const selection = useBulkSelection(() => files);
  const dense = $derived(isPower());
  const view = $derived(page.url.searchParams.get('view') === 'table' ? 'table' : 'grid');
  const filtered = $derived(
    ['search', 'type', 'fix', 'tags'].some((key) => page.url.searchParams.get(key))
  );

  // The open file: in the details column on wide screens, in the edit dialog otherwise
  const wide = new MediaQuery('min-width: 1280px');
  let currentId = $state<string | null>(null);
  let focused = $state<MediaFile | null>(null);
  const current = $derived(
    files.find((file) => file.id === currentId) ?? (focused?.id === currentId ? focused : null)
  );
  let details = $state<ReturnType<typeof FileDetails>>();
  let editing = $state<MediaFile | null>(null);

  /** True when there's nothing unsaved, or the user lets it go. */
  async function canLeaveFile() {
    if (!details?.isDirty()) return true;
    return confirm({
      title: m.media_discard_changes(),
      confirmLabel: m.common_discard(),
      destructive: true
    });
  }

  async function openFile(file: MediaFile) {
    if (file.id === currentId) return;
    if (!(await canLeaveFile())) return;
    if (wide.current) currentId = file.id;
    else editing = file;
  }

  async function closeFile() {
    if (!(await canLeaveFile())) return;
    currentId = null;
  }

  // The command bar links to a file as `?focus=<id>`: open it, then drop the parameter
  afterNavigate(async () => {
    const id = page.url.searchParams.get('focus');
    if (!id) return;
    await goto(withParams(page.url, { focus: null }), { replace: true, reset: false });
    let file = files.find((f) => f.id === id);
    if (!file) {
      const result = await getFileById({ fileId: id });
      if (!result.success || !result.file) return;
      file = result.file as unknown as MediaFile;
      focused = file;
    }
    openFile(file);
  });

  // Search, as you type
  let search = $state(untrack(() => data.filters.search));
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  function onSearch() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(
      () => goto(withParams(page.url, { search: search.trim() }), { replace: true, reset: false }),
      300
    );
  }

  const sorts = $derived([
    { value: 'newest', label: m.media_sort_newest() },
    { value: 'oldest', label: m.media_sort_oldest() },
    { value: 'name', label: m.media_sort_name() },
    { value: 'largest', label: m.media_sort_largest() }
  ]);

  // Uploads: the button, U, or files dropped anywhere on the page
  const uploads = new UploadTracker();
  let dropping = $state(false);

  async function upload(list: FileList | File[]) {
    const uploaded = await uploads.upload(list);
    if (uploaded.length) await refreshAll();
  }

  function pickFiles() {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.onchange = () => input.files && upload(input.files);
    input.click();
  }

  const carriesFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');

  // Deleting
  let deleteOpen = $state(false);
  let deleting = $state(false);
  let pendingDelete = $state<string[]>([]);

  function requestDelete(ids: string[]) {
    if (!ids.length) return;
    pendingDelete = ids;
    deleteOpen = true;
  }

  async function executeDelete() {
    deleting = true;
    try {
      const result = await deleteFiles({ ids: pendingDelete });
      if (toastResult(result, m.toast_files_deleted, m.toast_files_delete_failed)) {
        if (currentId && pendingDelete.includes(currentId)) currentId = null;
        selection.clearSelection();
        deleteOpen = false;
        await refreshAll();
      }
    } catch {
      toast.error(m.toast_files_delete_failed());
    } finally {
      deleting = false;
    }
  }

  async function copyLink(file: MediaFile) {
    try {
      await navigator.clipboard.writeText(new URL(file.url, location.origin).href);
      toast.success(m.media_link_copied());
    } catch {
      toast.error(m.media_link_copy_failed());
    }
  }

  function downloadSelected() {
    for (const file of files.filter((f) => selection.selectedItems.includes(f.id))) {
      const link = document.createElement('a');
      link.href = file.url;
      link.download = file.name;
      link.click();
    }
  }

  // Tags for the selection: add, replace or remove
  let tagsOpen = $state(false);
  let tagsMode = $state<'add' | 'replace' | 'remove'>('add');
  let tagsPicked = $state<Tag[]>([]);
  const tagModes = $derived([
    { value: 'add' as const, label: m.media_action_add_tags() },
    { value: 'replace' as const, label: m.media_action_replace_tags() },
    { value: 'remove' as const, label: m.media_action_remove_tags() }
  ]);

  function openTags() {
    tagsMode = 'add';
    tagsPicked = [];
    tagsOpen = true;
  }

  async function applyTags() {
    try {
      const result = await updateFilesTags({
        ids: selection.selectedItems,
        tags: tagsPicked.map((tag) => tag.name),
        mode: tagsMode
      });
      if (toastResult(result, m.toast_tags_updated, m.toast_tags_update_failed)) {
        tagsOpen = false;
        selection.clearSelection();
        await refreshAll();
      }
    } catch {
      toast.error(m.toast_tags_update_failed());
    }
  }

  const selectedFiles = $derived(
    pluralize(selection.selectedCount, m.common_file_singular(), m.common_file_plural())
  );
</script>

<svelte:head>
  <title>{m.media_page_title()} - Sailor CMS</title>
</svelte:head>

<svelte:window
  ondragover={(e) => {
    if (!carriesFiles(e)) return;
    e.preventDefault();
    dropping = true;
  }}
  ondragleave={(e) => {
    if (!e.relatedTarget) dropping = false;
  }}
  ondrop={(e) => {
    if (!carriesFiles(e)) return;
    e.preventDefault();
    dropping = false;
    if (e.dataTransfer?.files.length) upload(e.dataTransfer.files);
  }}
/>

<div class="flex min-h-full flex-col">
  <Header
    title={m.media_page_title()}
    contained={false}
    compact={dense}
    showAddButton
    addLabel={m.media_upload()}
    addIcon={Upload}
    addKey="U"
    addButtonAction={pickFiles}
    submitting={uploads.busy}
  >
    {#snippet eyebrow()}
      <span class="text-muted-foreground text-sm">
        {data.counts.all}
        {pluralize(data.counts.all, m.common_file_singular(), m.common_file_plural())},
        {formatFileSize(data.counts.bytes)}
      </span>
    {/snippet}
  </Header>

  <div class="flex flex-1">
    <aside class={['hidden shrink-0 border-r px-4 lg:block', dense ? 'w-48 py-4' : 'w-56 py-6']}>
      <MediaFilters counts={data.counts} tags={data.tags} filters={data.filters} />
    </aside>

    <main class={['flex min-w-0 flex-1 flex-col px-6', dense ? 'gap-3 py-4' : 'gap-4 py-6']}>
      <BulkActionsBar
        selectedCount={selection.selectedCount}
        totalCount={selection.totalCount}
        onClear={selection.clearSelection}
        labels={{ singular: m.common_file_singular(), plural: m.common_file_plural() }}
        actions={[
          { label: m.media_edit_tags_label(), icon: TagIcon, onClick: openTags },
          { label: m.media_download(), icon: Download, onClick: downloadSelected },
          {
            label: m.common_delete(),
            icon: Trash2,
            variant: 'destructive',
            onClick: () => requestDelete(selection.selectedItems)
          }
        ]}
      >
        {#snippet filters()}
          <label
            class="border-input bg-background flex h-9 w-full items-center gap-2 rounded-md border px-2.5 sm:w-72"
          >
            <Search class="text-muted-foreground size-4 shrink-0" />
            <span class="sr-only">{m.media_search()}</span>
            <input
              type="search"
              bind:value={search}
              oninput={onSearch}
              placeholder={m.media_search()}
              class="min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
          </label>
          <div class="ml-auto flex items-center gap-2">
            <span class="text-muted-foreground text-sm">{m.collections_sort_label()}</span>
            <Select.Root
              type="single"
              value={data.filters.sort}
              onValueChange={(value) => value && goto(withParams(page.url, { sort: value }))}
            >
              <Select.Trigger>
                {sorts.find((sort) => sort.value === data.filters.sort)?.label}
              </Select.Trigger>
              <Select.Content>
                {#each sorts as sort (sort.value)}
                  <Select.Item value={sort.value}>{sort.label}</Select.Item>
                {/each}
              </Select.Content>
            </Select.Root>
            <nav class="bg-muted flex rounded-lg p-0.5" aria-label={m.collections_layout()}>
              {#each [{ value: 'grid', icon: LayoutGrid, label: m.media_view_grid() }, { value: 'table', icon: Table2, label: m.media_view_table() }] as option (option.value)}
                <a
                  href={withParams(page.url, { view: option.value === 'table' ? 'table' : null })}
                  aria-current={view === option.value ? 'page' : undefined}
                  aria-label={option.label}
                  title={option.label}
                  class="text-muted-foreground hover:text-foreground aria-[current=page]:bg-background aria-[current=page]:text-foreground flex size-8 items-center justify-center rounded-md aria-[current=page]:shadow-sm"
                >
                  <option.icon class="size-4" />
                </a>
              {/each}
            </nav>
          </div>
        {/snippet}
      </BulkActionsBar>

      {#if !dense && data.counts.all > 0}
        <p
          class="text-muted-foreground flex items-center justify-center gap-2 rounded-xl border-2 border-dashed py-3 text-sm"
        >
          <UploadCloud class="size-4" />{m.media_drop_hint()}
        </p>
      {/if}

      {#if data.counts.all === 0}
        <button
          type="button"
          onclick={pickFiles}
          class="text-muted-foreground hover:border-primary hover:text-foreground flex flex-col items-center gap-2 rounded-xl border-2 border-dashed py-16"
        >
          <UploadCloud class="size-8" />
          <span class="text-foreground font-semibold">{m.media_empty_title()}</span>
          <span class="text-sm">{m.media_drop_hint()}</span>
        </button>
      {:else if !files.length}
        <div class="flex flex-col items-center gap-2 py-16 text-center">
          <p class="font-semibold">{m.media_empty_no_files()}</p>
          {#if filtered}
            <Button variant="outline" href="/sailor/media">{m.media_clear_filters()}</Button>
          {/if}
        </div>
      {:else if view === 'table'}
        <MediaTable
          {files}
          {dense}
          {currentId}
          selectedItems={selection.selectedItems}
          onSelect={selection.handleSelect}
          onSelectAll={selection.handleSelectAll}
          onOpen={openFile}
          onCopyLink={copyLink}
          onDelete={(id) => requestDelete([id])}
        >
          {#snippet footer()}
            <Pagination
              class=""
              {...pagination}
              useUrlNavigation
              showTotalItems
              showPageSizeSelector
            />
          {/snippet}
        </MediaTable>
      {:else}
        <MediaGrid
          {files}
          {dense}
          {currentId}
          selectedItems={selection.selectedItems}
          onSelect={selection.handleSelect}
          onOpen={openFile}
        />
        <Pagination {...pagination} useUrlNavigation showTotalItems showPageSizeSelector />
      {/if}
    </main>

    {#if current && wide.current}
      {#key current.id}
        <FileDetails
          bind:this={details}
          file={current}
          onClose={closeFile}
          onEditImage={() => (editing = current)}
          onDelete={() => requestDelete([current.id])}
        />
      {/key}
    {/if}
  </div>
</div>

{#if dropping}
  <div
    class="bg-primary/5 border-primary pointer-events-none fixed inset-3 z-50 flex items-center justify-center rounded-2xl border-2 border-dashed"
    aria-hidden="true"
  >
    <p class="bg-background flex items-center gap-2 rounded-lg px-4 py-2 font-semibold shadow-lg">
      <UploadCloud class="text-primary size-5" />{m.media_drop_now()}
    </p>
  </div>
{/if}

<FileUploadProgress tracker={uploads} altHref="/sailor/media?fix=alt" />

{#if editing}
  <MediaEditModal
    open
    file={editing}
    onClose={() => (editing = null)}
    onSave={async () => {
      await refreshAll();
    }}
  />
{/if}

<DeleteDialog
  bind:open={deleteOpen}
  itemCount={pendingDelete.length}
  labels={{ singular: m.common_file_singular(), plural: m.common_file_plural() }}
  onConfirm={executeDelete}
  isLoading={deleting}
/>

<Dialog.Root bind:open={tagsOpen}>
  <Dialog.Content class="sm:max-w-md">
    <Dialog.Header>
      <Dialog.Title>{m.media_tags_dialog_title()}</Dialog.Title>
      <Dialog.Description>
        {m.media_tags_dialog_for({ count: selection.selectedCount, files: selectedFiles })}
      </Dialog.Description>
    </Dialog.Header>
    <div class="flex flex-col gap-4">
      <div class="bg-muted flex rounded-lg p-0.5 text-sm font-semibold" role="radiogroup">
        {#each tagModes as mode (mode.value)}
          <button
            type="button"
            role="radio"
            aria-checked={tagsMode === mode.value}
            class={[
              'flex-1 rounded-md py-1.5',
              tagsMode === mode.value
                ? 'bg-background shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            ]}
            onclick={() => (tagsMode = mode.value)}
          >
            {mode.label}
          </button>
        {/each}
      </div>
      <TagsInput
        value={tagsPicked}
        scope="media"
        onChange={(next) => (tagsPicked = next as Tag[])}
        placeholder={m.media_edit_tags_placeholder()}
      />
    </div>
    <Dialog.Footer>
      <Button variant="ghost" onclick={() => (tagsOpen = false)}>{m.common_cancel()}</Button>
      <Button onclick={applyTags} disabled={!tagsPicked.length}>
        {tagModes.find((mode) => mode.value === tagsMode)?.label}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
