<script lang="ts">
  import { Checkbox } from 'sailorcms/components/ui/checkbox/index.js';
  import type { FileType } from 'sailorcms/core/files/file';
  import FileTile from 'sailorcms/components/sailor/files/FileTile.svelte';
  import { m } from '$sailor/i18n';

  /**
   * Files as square tiles: images missing alt text are flagged, the open one is ringed,
   * and a checkbox shows on hover, or on every tile once some are picked.
   */
  let {
    files,
    selectedItems,
    currentId = null,
    dense = false,
    onSelect,
    onOpen
  }: {
    files: FileType[];
    selectedItems: string[];
    currentId?: string | null;
    /** Smaller tiles without names, for Compact. */
    dense?: boolean;
    onSelect: (id: string, selected: boolean) => void;
    onOpen: (file: FileType) => void;
  } = $props();

  const picking = $derived(selectedItems.length > 0);
</script>

<ul
  class={[
    'grid',
    dense
      ? 'grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2'
      : 'grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3'
  ]}
>
  {#each files as file (file.id)}
    {const image = $derived(file.mime_type?.startsWith('image/'))}
    {const current = $derived(file.id === currentId)}
    {const selected = $derived(selectedItems.includes(file.id))}
    <li class="group relative flex flex-col gap-2">
      <button
        type="button"
        onclick={() => onOpen(file)}
        aria-label={file.title || file.name}
        aria-pressed={current}
        class={[
          'bg-muted relative aspect-square overflow-hidden rounded-lg',
          current
            ? 'ring-primary ring-offset-background ring-3 ring-offset-2'
            : 'ring-border hover:ring-primary ring-1 hover:ring-2'
        ]}
      >
        <FileTile {file} class="rounded-none" label={false}>
          {#if image && !file.alt?.trim()}
            <span
              class="bg-background text-warning absolute bottom-2 left-2 rounded px-2 py-0.5 text-xs font-semibold"
            >
              {m.media_no_alt()}
            </span>
          {/if}
        </FileTile>
      </button>
      <Checkbox
        checked={selected}
        onCheckedChange={(on) => onSelect(file.id, !!on)}
        aria-label={m.media_select_file({ name: file.name })}
        class={[
          'bg-background absolute top-2 left-2',
          !picking && !selected && 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
        ]}
      />
      {#if !dense}
        <span class="text-hint truncate font-medium" title={file.name}>{file.name}</span>
      {/if}
    </li>
  {/each}
</ul>
