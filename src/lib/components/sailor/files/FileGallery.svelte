<script lang="ts">
  import FileTile, { type TileFile } from 'sailorcms/components/sailor/files/FileTile.svelte';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { Trash2, X, Plus, ImagePlus, FilePlus } from '@lucide/svelte';
  import Grid from 'sailorcms/components/sailor/dnd/Grid.svelte';
  import { getFiles, restoreFile } from 'sailorcms/remote/files.remote.js';
  import { toast, toastResult } from 'sailorcms/core/ui/toast';
  import { m } from '$sailor/i18n';
  import { refreshAll } from '$app/navigation';
  import { SvelteSet } from 'svelte/reactivity';

  /**
   * Picked files as tiles, sized by the space they have. One image fills the
   * width; several form a grid that fits as many columns as the width allows,
   * reordered by dragging; other files are listed by name. Without
   * `onChange` it only shows them.
   */
  let {
    ids,
    multiple = false,
    fileType = 'all',
    onChange,
    onAdd
  }: {
    ids: string[];
    multiple?: boolean;
    fileType?: 'image' | 'document' | 'all';
    /** Called with the new ids on remove or reorder; leave out to only show. */
    onChange?: (ids: string[]) => void;
    /** Opens the picker; adds the add and replace affordances. */
    onAdd?: () => void;
  } = $props();

  const images = $derived(fileType === 'image');
  const addLabel = $derived(
    images
      ? multiple
        ? m.file_field_add_images()
        : m.file_field_add_image()
      : multiple
        ? m.file_field_add_files()
        : m.file_field_add_file()
  );

  /** Picking several and removing them together pays off only in longer lists. */
  const BULK_FROM = 7;

  const editable = $derived(!!onChange);
  const selected = new SvelteSet<string>();

  /** Each picked id with its file row, or null when the file is gone. */
  const picked: Array<{ id: string; file: TileFile | null }> = $derived.by(() => {
    if (ids.length === 0) return [];
    const result = getFiles({ ids, limit: Math.max(50, ids.length), type: fileType }).current;
    const files: TileFile[] =
      result?.success && 'files' in result ? ((result.files as TileFile[]) ?? []) : [];
    return ids.map((id) => ({ id, file: files.find((f) => f.id === id) ?? null }));
  });

  // Images (and files that are gone, which were most likely images) go in tiles
  const allImages = $derived(
    picked.every((p) => !p.file || p.file.mime_type?.startsWith('image/'))
  );
  const bulk = $derived(multiple && editable && ids.length >= BULK_FROM);

  function remove(id: string) {
    selected.delete(id);
    onChange?.(ids.filter((v) => v !== id));
  }

  function removeSelected() {
    onChange?.(ids.filter((id) => !selected.has(id)));
    selected.clear();
  }

  function toggle(id: string, on: boolean) {
    if (on) selected.add(id);
    else selected.delete(id);
  }

  function selectAll() {
    for (const id of ids) selected.add(id);
  }

  async function restore(id: string) {
    try {
      const result = await restoreFile({ fileId: id });
      if (toastResult(result, m.toast_file_restored, m.toast_restore_file_failed)) {
        await refreshAll();
      }
    } catch {
      toast.error(m.toast_restore_file_failed());
    }
  }
</script>

<div class="flex flex-col gap-2">
  {#if ids.length === 0}
    {#if onAdd}
      <button
        type="button"
        onclick={onAdd}
        class={[
          'border-input text-muted-foreground hover:border-primary hover:text-primary text-hint flex w-full flex-col items-center justify-center gap-1.5 rounded-md border border-dashed transition-colors',
          images ? 'h-32' : 'h-16'
        ]}
      >
        {#if images}
          <ImagePlus class="size-5" />
        {:else}
          <FilePlus class="size-5" />
        {/if}
        {addLabel}
      </button>
    {:else}
      <span class="text-muted-foreground text-hint">—</span>
    {/if}
  {:else if !allImages}
    <!-- Documents and mixed lists, by name -->
    <ul class="flex flex-col gap-1.5">
      {#each picked as { id, file } (id)}
        <li class="flex items-center gap-3 rounded-md border p-1.5">
          <div class="size-10 shrink-0">
            <FileTile {file} width={80} label={false} onRestore={() => restore(id)} />
          </div>
          <span class="min-w-0 flex-1 truncate text-sm">
            {file?.title || file?.name || m.file_field_missing_name()}
          </span>
          {#if editable}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              class="size-7"
              aria-label={m.file_field_remove()}
              onclick={() => remove(id)}
            >
              <X class="size-3.5" />
            </Button>
          {/if}
        </li>
      {/each}
      {#if onAdd && (multiple || ids.length === 0)}
        <li>
          <button
            type="button"
            onclick={onAdd}
            class="border-input text-muted-foreground hover:border-primary hover:text-primary text-hint flex w-full items-center gap-2 rounded-md border border-dashed p-2.5 transition-colors"
          >
            <Plus class="size-4" />
            {addLabel}
          </button>
        </li>
      {:else if onAdd}
        <li>
          <Button type="button" variant="ghost" size="sm" class="h-7 px-2" onclick={onAdd}>
            {m.file_controls_replace()}
          </Button>
        </li>
      {/if}
    </ul>
  {:else if !multiple}
    <!-- One image fills the field's width -->
    <div class="h-60 w-full">
      <FileTile
        file={picked[0].file}
        width={960}
        height={480}
        controls={editable ? [...(onAdd ? (['replace'] as const) : []), 'copy', 'remove'] : []}
        onReplace={onAdd}
        onRemove={() => remove(picked[0].id)}
        onRestore={() => restore(picked[0].id)}
      />
    </div>
  {:else}
    {#if bulk && selected.size > 0}
      <div class="flex items-center gap-2 text-sm">
        <Button
          type="button"
          variant="destructive"
          size="sm"
          class="h-7 px-2"
          onclick={removeSelected}
        >
          <Trash2 class="mr-1 size-3" />
          {m.file_field_delete_count({ count: selected.size })}
        </Button>
        <Button type="button" variant="outline" size="sm" class="h-7 px-2" onclick={selectAll}>
          {m.file_field_select_all()}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          class="h-7 px-2"
          onclick={() => selected.clear()}
        >
          {m.file_field_cancel()}
        </Button>
      </div>
    {/if}
    <Grid
      items={picked}
      onItemsChange={(items) => onChange?.(items.map((item) => item.id))}
      onItemRemove={remove}
    >
      {#snippet children({
        item,
        dragHandleAttributes,
        isDragging
      }: {
        item: { id: string; file: TileFile | null };
        dragHandleAttributes: Record<string, unknown>;
        isDragging: boolean;
      })}
        <div class={['aspect-square', isDragging && 'opacity-50']}>
          <FileTile
            file={item.file}
            controls={!editable
              ? []
              : bulk
                ? ['select', 'drag', 'copy', 'remove']
                : ['drag', 'copy', 'remove']}
            selected={selected.has(item.id)}
            selectionActive={selected.size > 0}
            onSelect={(on) => toggle(item.id, on)}
            onRemove={() => remove(item.id)}
            onRestore={() => restore(item.id)}
            {dragHandleAttributes}
          />
        </div>
      {/snippet}
      {#snippet trailing()}
        {#if onAdd}
          <button
            type="button"
            onclick={onAdd}
            aria-label={addLabel}
            title={addLabel}
            class="border-input text-muted-foreground hover:border-primary hover:text-primary flex aspect-square items-center justify-center rounded-md border border-dashed transition-colors"
          >
            <Plus class="size-6" />
          </button>
        {/if}
      {/snippet}
    </Grid>
  {/if}
</div>
