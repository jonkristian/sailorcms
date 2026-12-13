<script lang="ts">
  import { m } from '$sailor/i18n';
  import FileTile, { type TileFile } from './FileTile.svelte';

  /**
   * A file in a table row: its thumbnail and its title, else its name (the name is the
   * tooltip). The media library and recovery show files the same way through this.
   * `checkAlt` flags an image without alt text; `current` rings the thumbnail.
   */
  let {
    file,
    dense = false,
    current = false,
    checkAlt = false
  }: {
    file: TileFile;
    dense?: boolean;
    current?: boolean;
    checkAlt?: boolean;
  } = $props();

  const missingAlt = $derived(
    checkAlt && !!file.mime_type?.startsWith('image/') && !file.alt?.trim()
  );
</script>

<span class="flex min-w-0 items-center gap-3">
  <span
    class={[
      'bg-muted flex shrink-0 items-center justify-center overflow-hidden rounded',
      dense ? 'size-7' : 'size-10',
      current && 'ring-primary ring-2'
    ]}
  >
    <FileTile {file} width={80} label={false} class="rounded-none" />
  </span>
  <span class="flex min-w-0 flex-col">
    <span class="truncate font-medium" title={file.name ?? undefined}>
      {file.title || file.name}
    </span>
    {#if missingAlt}
      <span class="text-warning text-xs font-semibold">{m.media_no_alt()}</span>
    {/if}
  </span>
</span>
