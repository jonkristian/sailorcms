<script lang="ts">
  import WakeLoader from 'sailorcms/components/sailor/harbour/WakeLoader.svelte';
  import FileTile from './FileTile.svelte';
  import { browser } from '$app/env';
  import * as Sheet from 'sailorcms/components/ui/sheet/index.js';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import * as Table from 'sailorcms/components/ui/table/index.js';
  import { Checkbox } from 'sailorcms/components/ui/checkbox/index.js';
  import Upload from '@lucide/svelte/icons/upload';
  import X from '@lucide/svelte/icons/x';
  import { formatDate } from 'sailorcms/core/utils/date';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';
  import { formatDimensions, formatFileSize, type FileType } from 'sailorcms/core/files/file';
  import { toast } from 'sailorcms/core/ui/toast';
  import { getFiles } from 'sailorcms/remote/files.remote.js';
  import { FilePicking, libraryPage, pickedFiles } from 'sailorcms/core/files/file-picking.svelte';
  import { UploadTracker } from 'sailorcms/components/sailor/files/upload-tracker.svelte';
  import FileUploadProgress from 'sailorcms/components/sailor/FileUploadProgress.svelte';
  import VerticalList from 'sailorcms/components/sailor/dnd/VerticalList.svelte';
  import SearchField from 'sailorcms/components/sailor/SearchField.svelte';
  import Pagination from 'sailorcms/components/sailor/Pagination.svelte';
  import EmptyState from 'sailorcms/components/sailor/EmptyState.svelte';
  import IconAction from 'sailorcms/components/sailor/editor/IconAction.svelte';
  import { m } from '$sailor/i18n';
  import { MediaQuery } from 'svelte/reactivity';

  /**
   * Picks files from the library in a bottom sheet: the picked ones on the left (drag to
   * order them), the library in the middle, the one in focus previewed on the right. On
   * phones it's the library alone, and picking the one file a field takes closes it.
   * Uploading here adds to the library, and picks the file when only one can be.
   */
  let {
    value = $bindable(''),
    fileType = 'document',
    multiple = false,
    open = $bindable(false),
    onSelect,
    onOpenChange = (isOpen: boolean) => (open = isOpen)
  }: {
    value?: string | string[];
    onSelect?: (value: string | string[]) => void;
    fileType?: 'image' | 'document' | 'all';
    multiple?: boolean;
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
  } = $props();

  let previewFile: FileType | null = $state(null);
  const phone = new MediaQuery('max-width: 767px', false);
  const uploads = new UploadTracker();
  const picking = new FilePicking(() => ({ fileType, multiple, value }));

  // The library page on show, fetched while the sheet is open, and the picked files
  const listing = $derived(open ? getFiles(picking.listArgs) : null);
  const library = $derived(libraryPage(listing?.current, picking.pageSize));
  const selectedFiles = $derived(
    picking.selected.length
      ? pickedFiles(getFiles({ ids: picking.selected }).current, picking.selected)
      : []
  );

  function handleSelect(id: string) {
    const next = picking.toggle(id);
    onSelect?.(next);
    if (phone.current && !multiple && next) onOpenChange(false);
  }

  function goTo(next: number) {
    picking.goTo(next);
    previewFile = null;
  }

  async function copyFilename(name: string) {
    try {
      await navigator.clipboard.writeText(name);
      toast.success(m.toast_filename_copied());
    } catch {
      toast.error(m.toast_filename_copy_failed());
    }
  }

  async function upload(fileList: FileList) {
    const uploaded = await uploads.upload(fileList);
    if (!uploaded.length) return;
    await listing?.refresh();
    const next = picking.afterUpload(uploaded);
    if (next !== null) onSelect?.(next);
  }

  function pickToUpload() {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept =
      fileType === 'image' ? 'image/*' : fileType === 'document' ? '.pdf,.doc,.docx,.txt' : '*/*';
    input.onchange = () => {
      if (input.files?.length) upload(input.files);
    };
    input.click();
  }

  function onRowKey(e: KeyboardEvent, file: FileType, index: number) {
    const row = e.currentTarget as HTMLElement;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleSelect(file.id);
    } else if (e.key === 'ArrowDown' && index < library.files.length - 1) {
      e.preventDefault();
      previewFile = library.files[index + 1];
      (row.nextElementSibling as HTMLElement)?.focus();
    } else if (e.key === 'ArrowUp' && index > 0) {
      e.preventDefault();
      previewFile = library.files[index - 1];
      (row.previousElementSibling as HTMLElement)?.focus();
    } else if (e.key === 'Escape') {
      previewFile = null;
    }
  }
</script>

{#if browser}
  <Sheet.Root {open} {onOpenChange}>
    <Sheet.Content
      side="bottom"
      class="flex flex-col gap-0 p-0 data-[side=bottom]:h-[85dvh] data-[side=bottom]:max-h-[85dvh] data-[side=bottom]:min-h-[85dvh] md:data-[side=bottom]:h-[65vh] md:data-[side=bottom]:max-h-[65vh] md:data-[side=bottom]:min-h-[65vh]"
    >
      <!-- Clear of the sheet's close button on the right -->
      <Sheet.Header class="flex-row items-center gap-3 border-b p-4 pr-14">
        <SearchField
          bind:value={picking.search}
          oninput={() => picking.runSearch(picking.search)}
          placeholder={m.file_picker_search_placeholder()}
          class="min-w-0 flex-1 sm:w-72 sm:flex-none"
        />
        {const uploadLabel = $derived(
          multiple ? m.file_picker_upload_many() : m.file_picker_upload_one()
        )}
        <Button
          variant="outline"
          disabled={uploads.busy}
          onclick={pickToUpload}
          title={uploadLabel}
          class="max-sm:w-9 max-sm:px-0"
        >
          {#if uploads.busy}<WakeLoader label={m.overlay_loading()} />{:else}<Upload />{/if}
          <span class="max-sm:sr-only">{uploadLabel}</span>
        </Button>
      </Sheet.Header>

      <div class="flex min-h-0 flex-1">
        <!-- What's picked, in order -->
        <aside
          class="bg-muted/30 hidden w-44 shrink-0 flex-col gap-3 overflow-auto border-r p-4 md:flex"
        >
          <h4 class="text-sm font-semibold">{m.file_picker_selected_files()}</h4>
          {#if selectedFiles.length > 0}
            <VerticalList
              items={selectedFiles}
              onItemsChange={(next) => onSelect?.(next.map((item) => item.id))}
            >
              {#snippet children({
                item: selectedFile,
                dragHandleAttributes,
                isDragging
              }: {
                item: any;
                dragHandleAttributes: any;
                isDragging: boolean;
              })}
                <div class={['aspect-square', isDragging && 'opacity-70']}>
                  <FileTile
                    file={selectedFile}
                    width={240}
                    controls={['drag', 'copy', 'remove']}
                    onCopy={copyFilename}
                    onRemove={() => handleSelect(selectedFile.id)}
                    {dragHandleAttributes}
                  />
                </div>
              {/snippet}
            </VerticalList>
          {:else}
            <p class="text-muted-foreground text-hint">{m.file_picker_click_to_select()}</p>
          {/if}
        </aside>

        <!-- The library -->
        <div class="flex min-w-0 flex-1 flex-col">
          {#if !listing?.current}
            <div class="flex flex-1 items-center justify-center">
              <WakeLoader class="text-muted-foreground size-6" />
            </div>
          {:else if library.files.length === 0}
            <div class="flex flex-1 items-center justify-center p-4">
              <EmptyState text={m.file_picker_no_files_found()} />
            </div>
          {:else}
            <div class={['min-h-0 flex-1 overflow-auto', listing.loading && 'opacity-60']}>
              <Table.Root>
                <Table.Header class="bg-background sticky top-0 z-10">
                  <Table.Row>
                    <Table.Head class="w-10 px-4">
                      <span class="sr-only">{m.file_picker_select_file()}</span>
                    </Table.Head>
                    <Table.Head class="w-14"></Table.Head>
                    <Table.Head>{m.file_picker_filename()}</Table.Head>
                    <Table.Head class="text-right max-sm:hidden">{m.file_picker_size()}</Table.Head>
                    <Table.Head class="px-4 text-right max-sm:hidden">
                      {m.file_picker_date()}
                    </Table.Head>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {#each library.files as file, index (file.id)}
                    {const selected = $derived(picking.isSelected(file.id))}
                    <Table.Row
                      class={[
                        'cursor-pointer',
                        selected
                          ? 'bg-primary/10 hover:bg-primary/15'
                          : previewFile?.id === file.id && 'bg-muted/70'
                      ]}
                      onclick={() => {
                        previewFile = file;
                        handleSelect(file.id);
                      }}
                      onkeydown={(e) => onRowKey(e, file, index)}
                      tabindex={0}
                      aria-selected={selected}
                    >
                      <Table.Cell class="px-4">
                        <Checkbox
                          checked={selected}
                          onCheckedChange={() => handleSelect(file.id)}
                          onclick={(e) => e.stopPropagation()}
                          aria-label={selected
                            ? m.file_picker_deselect_file()
                            : m.file_picker_select_file()}
                        />
                      </Table.Cell>
                      <Table.Cell class="py-2">
                        <div
                          class={[
                            'size-10 overflow-hidden rounded-md border',
                            selected && 'border-primary'
                          ]}
                        >
                          <FileTile {file} width={80} label={false} class="rounded-none" />
                        </div>
                      </Table.Cell>
                      <Table.Cell class="w-full max-w-0 truncate font-medium" title={file.name}>
                        {file.name}
                      </Table.Cell>
                      <Table.Cell
                        class="text-muted-foreground text-right tabular-nums max-sm:hidden"
                      >
                        {formatFileSize(file.size ?? 0)}
                      </Table.Cell>
                      <Table.Cell class="text-muted-foreground px-4 text-right max-sm:hidden">
                        {file.created_at ? formatDate(file.created_at, getUserLocale()) : '—'}
                      </Table.Cell>
                    </Table.Row>
                  {/each}
                </Table.Body>
              </Table.Root>
            </div>
          {/if}
          <Pagination
            class="border-t px-4 py-3"
            page={Math.min(picking.page, library.totalPages)}
            pageSize={picking.pageSize}
            totalItems={library.total}
            totalPages={library.totalPages}
            hasNextPage={picking.page < library.totalPages}
            hasPreviousPage={picking.page > 1}
            onPageChange={async (next) => goTo(next)}
            onPageSizeChange={async (size) => {
              picking.setPageSize(size);
              previewFile = null;
            }}
          />
        </div>

        <!-- The file in focus -->
        {#if previewFile}
          <aside
            class="bg-muted/30 hidden w-72 shrink-0 flex-col gap-4 overflow-auto border-l p-4 md:flex"
          >
            <div class="flex items-center justify-between">
              <h4 class="text-sm font-semibold">{m.file_picker_preview()}</h4>
              <IconAction icon={X} label={m.common_close()} onclick={() => (previewFile = null)} />
            </div>
            <div class="aspect-square overflow-hidden rounded-md border">
              <FileTile file={previewFile} width={640} fit="contain" class="rounded-none" />
            </div>
            <div class="flex flex-col gap-1 text-sm">
              <p class="font-medium break-words">{previewFile.name}</p>
              <p class="text-muted-foreground">
                {formatFileSize(previewFile.size ?? 0)}{formatDimensions(previewFile)
                  ? ` · ${formatDimensions(previewFile)}`
                  : ''}{previewFile.created_at
                  ? ` · ${formatDate(previewFile.created_at, getUserLocale())}`
                  : ''}
              </p>
            </div>
          </aside>
        {/if}
      </div>
    </Sheet.Content>
  </Sheet.Root>

  <FileUploadProgress tracker={uploads} />
{/if}
