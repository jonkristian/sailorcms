<script lang="ts">
  import WakeLoader from 'sailorcms/components/sailor/harbour/WakeLoader.svelte';
  import FileTile from './FileTile.svelte';
  import { browser } from '$app/env';
  import * as Sheet from 'sailorcms/components/ui/sheet/index.js';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import * as Table from 'sailorcms/components/ui/table/index.js';
  import { Checkbox } from 'sailorcms/components/ui/checkbox/index.js';
  import { Upload, X } from '@lucide/svelte';
  import { formatDate } from 'sailorcms/core/utils/date';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';
  import { formatFileSize, type FileType } from 'sailorcms/core/files/file';
  import { debounce } from 'sailorcms/core/utils/debounce';
  import { toast } from 'sailorcms/core/ui/toast';
  import { getFiles } from 'sailorcms/remote/files.remote.js';
  import { UploadTracker } from 'sailorcms/components/sailor/files/upload-tracker.svelte';
  import FileUploadProgress from 'sailorcms/components/sailor/FileUploadProgress.svelte';
  import VerticalList from 'sailorcms/components/sailor/dnd/VerticalList.svelte';
  import SearchField from 'sailorcms/components/sailor/SearchField.svelte';
  import Pagination from 'sailorcms/components/sailor/Pagination.svelte';
  import EmptyState from 'sailorcms/components/sailor/EmptyState.svelte';
  import IconAction from 'sailorcms/components/sailor/editor/IconAction.svelte';
  import { m } from '$sailor/i18n';

  /**
   * Picks files from the library in a bottom sheet: the picked ones on the left (drag to
   * order them), the library in the middle, the one in focus previewed on the right.
   * Uploading here adds to the library, and picks the file when only one can be.
   */
  let {
    value = $bindable(''),
    fileType = 'document',
    multiple = false,
    open = $bindable(false),
    selectOnRowClick = false,
    onSelect,
    onOpenChange = (isOpen: boolean) => (open = isOpen)
  }: {
    value?: string | string[];
    onSelect?: (value: string | string[]) => void;
    fileType?: 'image' | 'document' | 'all';
    multiple?: boolean;
    open?: boolean;
    selectOnRowClick?: boolean;
    onOpenChange?: (open: boolean) => void;
  } = $props();

  let search = $state('');
  let query = $state('');
  let page = $state(1);
  let pageSize = $state(20);
  let previewFile: FileType | null = $state(null);
  const uploads = new UploadTracker();

  // The library page on show, fetched while the sheet is open
  const listing = $derived(
    open
      ? getFiles({
          limit: pageSize,
          offset: (page - 1) * pageSize,
          type: fileType,
          search: query || undefined
        })
      : null
  );
  const files = $derived((listing?.current?.success ? listing.current.files : []) as FileType[]);
  const total = $derived(listing?.current?.success ? (listing.current.total ?? 0) : 0);
  const totalPages = $derived(Math.max(1, Math.ceil(total / pageSize)));

  const selectedValues = $derived(Array.isArray(value) ? value : value ? [value] : []);
  const selectedFiles: any[] = $derived.by(() => {
    if (selectedValues.length === 0) return [];
    const result = getFiles({ ids: selectedValues }).current;
    if (!result?.success || !result.files) return [];
    return selectedValues.map((id) => result.files?.find((f: any) => f.id === id)).filter(Boolean);
  });

  function handleSelect(id: string) {
    if (!onSelect) return;
    if (multiple) {
      onSelect(
        selectedValues.includes(id)
          ? selectedValues.filter((v) => v !== id)
          : [...selectedValues, id]
      );
    } else {
      // Stays open, so the pick can still be changed
      onSelect(id === value ? '' : id);
    }
  }

  const isSelected = (id: string) => selectedValues.includes(id);

  function goTo(next: number) {
    page = next;
    previewFile = null;
  }

  const runSearch = debounce((term: string) => {
    query = term.trim();
    goTo(1);
  }, 400);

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
    if (!multiple && uploaded.length === 1) handleSelect(uploaded[0].id);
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
    } else if (e.key === 'ArrowDown' && index < files.length - 1) {
      e.preventDefault();
      previewFile = files[index + 1];
      (row.nextElementSibling as HTMLElement)?.focus();
    } else if (e.key === 'ArrowUp' && index > 0) {
      e.preventDefault();
      previewFile = files[index - 1];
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
      class="flex flex-col gap-0 p-0 data-[side=bottom]:h-[65vh] data-[side=bottom]:max-h-[65vh] data-[side=bottom]:min-h-[65vh]"
    >
      <Sheet.Header class="flex-row flex-wrap items-center gap-3 border-b p-4">
        <SearchField
          bind:value={search}
          oninput={() => runSearch(search)}
          placeholder={m.file_picker_search_placeholder()}
          class="w-full sm:w-72"
        />
        <Button variant="outline" disabled={uploads.busy} onclick={pickToUpload}>
          {#if uploads.busy}<WakeLoader label={m.overlay_loading()} />{:else}<Upload />{/if}
          {multiple ? m.file_picker_upload_many() : m.file_picker_upload_one()}
        </Button>
      </Sheet.Header>

      <div class="flex min-h-0 flex-1">
        <!-- What's picked, in order -->
        <aside class="bg-muted/30 flex w-44 shrink-0 flex-col gap-3 overflow-auto border-r p-4">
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
            <p class="text-muted-foreground text-sm">{m.file_picker_click_to_select()}</p>
          {/if}
        </aside>

        <!-- The library -->
        <div class="flex min-w-0 flex-1 flex-col">
          {#if !listing?.current}
            <div class="flex flex-1 items-center justify-center">
              <WakeLoader class="text-muted-foreground size-6" />
            </div>
          {:else if files.length === 0}
            <div class="flex flex-1 items-center justify-center p-4">
              <EmptyState text={m.file_picker_no_files_found()} />
            </div>
          {:else}
            <div class={['min-h-0 flex-1 overflow-auto', listing.loading && 'opacity-60']}>
              <Table.Root>
                <Table.Header class="bg-background sticky top-0 z-10">
                  <Table.Row>
                    <Table.Head class="w-10 px-4"
                      ><span class="sr-only">{m.file_picker_select_file()}</span></Table.Head
                    >
                    <Table.Head class="w-14"></Table.Head>
                    <Table.Head>{m.file_picker_filename()}</Table.Head>
                    <Table.Head class="text-right">{m.file_picker_size()}</Table.Head>
                    <Table.Head class="px-4 text-right">{m.file_picker_date()}</Table.Head>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {#each files as file, index (file.id)}
                    {@const selected = isSelected(file.id)}
                    <Table.Row
                      class={[
                        'cursor-pointer',
                        selected
                          ? 'bg-primary/10 hover:bg-primary/15'
                          : previewFile?.id === file.id && 'bg-muted/70'
                      ]}
                      onclick={() => {
                        previewFile = file;
                        if (selectOnRowClick) handleSelect(file.id);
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
                      <Table.Cell class="py-1.5">
                        <div
                          class={[
                            'size-10 overflow-hidden rounded-md border',
                            selected && 'border-primary'
                          ]}
                        >
                          <FileTile {file} width={80} label={false} class="rounded-none" />
                        </div>
                      </Table.Cell>
                      <Table.Cell class="max-w-xs truncate font-medium" title={file.name}>
                        {file.name}
                      </Table.Cell>
                      <Table.Cell class="text-muted-foreground text-right tabular-nums">
                        {formatFileSize(file.size ?? 0)}
                      </Table.Cell>
                      <Table.Cell class="text-muted-foreground px-4 text-right">
                        {file.created_at ? formatDate(file.created_at, getUserLocale()) : '—'}
                      </Table.Cell>
                    </Table.Row>
                  {/each}
                </Table.Body>
              </Table.Root>
            </div>
          {/if}
          <Pagination
            class="border-t px-4 py-2"
            page={Math.min(page, totalPages)}
            {pageSize}
            totalItems={total}
            {totalPages}
            hasNextPage={page < totalPages}
            hasPreviousPage={page > 1}
            onPageChange={async (next) => goTo(next)}
            onPageSizeChange={async (size) => {
              pageSize = size;
              goTo(1);
            }}
          />
        </div>

        <!-- The file in focus -->
        {#if previewFile}
          <aside class="bg-muted/30 flex w-72 shrink-0 flex-col gap-4 overflow-auto border-l p-4">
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
                {formatFileSize(previewFile.size ?? 0)}{previewFile.created_at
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
