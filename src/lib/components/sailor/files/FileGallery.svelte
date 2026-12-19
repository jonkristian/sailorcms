<script lang="ts">
  import AddTile from '../AddTile.svelte';
  import FileTile, { type TileFile } from 'sailorcms/components/sailor/files/FileTile.svelte';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import X from '@lucide/svelte/icons/x';
  import Plus from '@lucide/svelte/icons/plus';
  import ImagePlus from '@lucide/svelte/icons/image-plus';
  import FilePlus from '@lucide/svelte/icons/file-plus';
  import Grid from 'sailorcms/components/sailor/dnd/Grid.svelte';
  import { getFiles, restoreFile } from 'sailorcms/remote/files.remote.js';
  import { toast, toastResult } from 'sailorcms/core/ui/toast';
  import { m } from '$sailor/i18n';
  import { refreshAll } from '$app/navigation';
  import { SvelteSet } from 'svelte/reactivity';
  import Crop from '@lucide/svelte/icons/crop';
  import FileUseDialog from './FileUseDialog.svelte';
  import {
    cropFits,
    fileUseId,
    type CropOption,
    type FileUse,
    type FileValueItem,
    type UsageCrop
  } from 'sailorcms/core/files/file-use';

  /**
   * Picked files as tiles, sized by the space they have. One image fills the
   * width; several form a grid that fits as many columns as the width allows,
   * reordered by dragging; other files are listed by name. Images can be
   * adjusted for this use (crop, alt text). Without `onChange` it only shows
   * them.
   */
  let {
    items,
    multiple = false,
    fileType = 'all',
    crop = null,
    onChange,
    onAdd
  }: {
    /** The field's value items: ids, or ids with this use's settings. */
    items: FileValueItem[];
    multiple?: boolean;
    fileType?: 'image' | 'document' | 'all';
    /** The field's per-use crop option; null when it takes none. */
    crop?: CropOption | null;
    /** Called with the new items on remove, reorder or adjust; leave out to only show. */
    onChange?: (items: FileValueItem[]) => void;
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

  type Picked = { id: string; item: FileValueItem; use: FileUse; file: TileFile | null };

  const ids = $derived(items.map((item) => fileUseId(item)!));

  /** Each picked item with its file row, or null when the file is gone. */
  const picked: Picked[] = $derived.by(() => {
    if (ids.length === 0) return [];
    const result = getFiles({ ids, limit: Math.max(50, ids.length), type: fileType }).current;
    const files: TileFile[] =
      result?.success && 'files' in result ? ((result.files as TileFile[]) ?? []) : [];
    return items.map((item, i) => ({
      id: ids[i],
      item,
      use: typeof item === 'string' ? { id: item } : item,
      file: files.find((f) => f.id === ids[i]) ?? null
    }));
  });

  /** The use whose settings are open. */
  let adjusting = $state<Picked | null>(null);

  function adjust(
    entry: Picked,
    settings: { crop: UsageCrop | null; alt_override: string | null }
  ) {
    // Sent even when empty, so clearing a setting clears the stored one
    const next: FileUse = { id: entry.id, ...settings };
    onChange?.(items.map((item) => (fileUseId(item) === entry.id ? next : item)));
  }

  /** The use's crop for its thumbnail, while the field's option still fits it. */
  const cropOf = (use: FileUse) => (cropFits(use.crop, crop) ? use.crop : null);

  // Images (and files that are gone, which were most likely images) go in tiles
  const allImages = $derived(
    picked.every((p) => !p.file || p.file.mime_type?.startsWith('image/'))
  );
  const bulk = $derived(multiple && editable && ids.length >= BULK_FROM);

  function remove(id: string) {
    selected.delete(id);
    onChange?.(items.filter((item) => fileUseId(item) !== id));
  }

  function removeSelected() {
    onChange?.(items.filter((item) => !selected.has(fileUseId(item)!)));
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

<!-- Marks a use with its own crop, or one the field's shape no longer fits -->
{#snippet useBadge(use: FileUse)}
  {#if crop && use.crop}
    {const fits = $derived(cropFits(use.crop, crop))}
    <span
      class={[
        'pointer-events-none absolute bottom-2 left-2 flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium',
        fits ? 'bg-black/70 text-white' : 'bg-warning text-white dark:text-black'
      ]}
      title={fits ? m.file_use_cropped() : m.file_use_crop_stale()}
    >
      <Crop class="size-3" />
      {fits ? m.file_use_cropped() : m.file_use_recrop()}
    </span>
  {/if}
{/snippet}

{#if adjusting?.file}
  {const entry = $derived(adjusting)}
  <FileUseDialog
    file={entry.file!}
    use={entry.use}
    {crop}
    onSave={(settings) => adjust(entry, settings)}
    onClose={() => (adjusting = null)}
  />
{/if}

<div class="flex flex-col gap-2">
  {#if ids.length === 0}
    {#if onAdd}
      <AddTile
        layout="stack"
        icon={images ? ImagePlus : FilePlus}
        label={addLabel}
        onclick={onAdd}
        class={images ? 'h-32' : 'h-16'}
      />
    {:else}
      <span class="text-muted-foreground text-hint">—</span>
    {/if}
  {:else if !allImages}
    <!-- Documents and mixed lists, by name -->
    <ul class="flex flex-col gap-2">
      {#each picked as { id, file } (id)}
        <li class="flex items-center gap-3 rounded-md border p-2">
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
              size="icon-sm"
              aria-label={m.file_field_remove()}
              onclick={() => remove(id)}
            >
              <X />
            </Button>
          {/if}
        </li>
      {/each}
      {#if onAdd && (multiple || ids.length === 0)}
        <li>
          <AddTile icon={Plus} label={addLabel} onclick={onAdd} />
        </li>
      {:else if onAdd}
        <li>
          <Button type="button" variant="ghost" size="sm" onclick={onAdd}>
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
        crop={cropOf(picked[0].use)}
        controls={editable
          ? [...(onAdd ? (['replace'] as const) : []), 'adjust', 'copy', 'remove']
          : []}
        onReplace={onAdd}
        onAdjust={() => (adjusting = picked[0])}
        onOpen={onAdd}
        openLabel={m.file_controls_replace()}
        onRemove={() => remove(picked[0].id)}
        onRestore={() => restore(picked[0].id)}
      >
        {@render useBadge(picked[0].use)}
      </FileTile>
    </div>
  {:else}
    {#if bulk && selected.size > 0}
      <div class="flex items-center gap-2 text-sm">
        <Button type="button" variant="destructive" size="sm" onclick={removeSelected}>
          <Trash2 />
          {m.file_field_delete_count({ count: selected.size })}
        </Button>
        <Button type="button" variant="outline" size="sm" onclick={selectAll}>
          {m.file_field_select_all()}
        </Button>
        <Button type="button" variant="ghost" size="sm" onclick={() => selected.clear()}>
          {m.file_field_cancel()}
        </Button>
      </div>
    {/if}
    <Grid
      items={picked}
      onItemsChange={(next) => onChange?.(next.map((entry) => entry.item))}
      onItemRemove={remove}
    >
      {#snippet children({
        item,
        dragHandleAttributes,
        isDragging
      }: {
        item: Picked;
        dragHandleAttributes: Record<string, unknown>;
        isDragging: boolean;
      })}
        <div class={['aspect-square', isDragging && 'opacity-50']}>
          <FileTile
            file={item.file}
            crop={cropOf(item.use)}
            controls={!editable
              ? []
              : bulk
                ? ['select', 'drag', 'adjust', 'copy', 'remove']
                : ['drag', 'adjust', 'copy', 'remove']}
            onAdjust={() => (adjusting = item)}
            selected={selected.has(item.id)}
            selectionActive={selected.size > 0}
            onSelect={(on) => toggle(item.id, on)}
            onRemove={() => remove(item.id)}
            onRestore={() => restore(item.id)}
            onOpen={onAdd}
            openLabel={addLabel}
            {dragHandleAttributes}
          >
            {@render useBadge(item.use)}
          </FileTile>
        </div>
      {/snippet}
      {#snippet trailing()}
        {#if onAdd}
          <AddTile layout="square" icon={Plus} label={addLabel} onclick={onAdd} />
        {/if}
      {/snippet}
    </Grid>
  {/if}
</div>
