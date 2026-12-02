<script lang="ts">
  import FileText from '@lucide/svelte/icons/file-text';
  import Video from '@lucide/svelte/icons/video';
  import { Checkbox } from 'sailorcms/components/ui/checkbox/index.js';
  import { getImage, type FileType } from 'sailorcms/core/files/file';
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
    /** Smaller tiles without names, for power editing. */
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
    {@const image = file.mime_type?.startsWith('image/')}
    {@const current = file.id === currentId}
    {@const selected = selectedItems.includes(file.id)}
    <li class="group relative flex flex-col gap-1.5">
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
        {#if image}
          <img
            src={getImage(file.id, { width: 320, height: 320 })}
            alt=""
            loading="lazy"
            class="size-full object-cover"
          />
          {#if !file.alt?.trim()}
            <span
              class="bg-background text-destructive absolute bottom-1.5 left-1.5 rounded px-1.5 text-[11px] font-semibold"
            >
              {m.media_no_alt()}
            </span>
          {/if}
        {:else}
          {@const Icon = file.mime_type?.startsWith('video/') ? Video : FileText}
          <span
            class="text-muted-foreground flex size-full flex-col items-center justify-center gap-1"
          >
            <Icon class="size-7" />
            <span class="text-xs font-semibold uppercase">
              {file.name.split('.').pop()}
            </span>
          </span>
        {/if}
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
        <span class="truncate text-[13px] font-medium" title={file.name}>{file.name}</span>
      {/if}
    </li>
  {/each}
</ul>
