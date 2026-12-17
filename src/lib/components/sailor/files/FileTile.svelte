<script lang="ts" module>
  /** The parts of a file row a tile shows. */
  export type TileFile = {
    id: string;
    name?: string | null;
    title?: string | null;
    url?: string | null;
    mime_type?: string | null;
    alt?: string | null;
    deleted_at?: string | Date | null;
  };
</script>

<script lang="ts">
  import GripVertical from '@lucide/svelte/icons/grip-vertical';
  import Copy from '@lucide/svelte/icons/copy';
  import X from '@lucide/svelte/icons/x';
  import ImageOff from '@lucide/svelte/icons/image-off';
  import FileText from '@lucide/svelte/icons/file-text';
  import Video from '@lucide/svelte/icons/video';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
  import { Checkbox } from 'sailorcms/components/ui/checkbox/index.js';
  import { getImage } from 'sailorcms/core/files/file';
  import type { ImageEditRect } from 'sailorcms/core/files/image-edits';
  import { m } from '$sailor/i18n';
  import type { Snippet } from 'svelte';

  /**
   * One file, as a thumbnail that fills its parent: the parent sets the size
   * and shape. Images come through the transform endpoint by id, so edits and
   * the focal point apply; other files show their kind; a file that's gone
   * shows as missing. Controls appear on hover, or always while selecting or on touch.
   * With `onOpen` the tile itself is a button, e.g. to pick another file.
   */
  let {
    file,
    width = 320,
    height = width,
    fit = 'cover',
    crop,
    label = true,
    controls = [],
    selected = false,
    selectionActive = false,
    onSelect,
    onRemove,
    onReplace,
    onAdjust,
    onCopy,
    onRestore,
    onOpen,
    openLabel = '',
    dragHandleAttributes = {},
    class: className = '',
    children
  }: {
    /** The file, or null when it no longer exists. */
    file: TileFile | null;
    /** Size to request from the transform endpoint. */
    width?: number;
    height?: number;
    /** `cover` crops to the tile around the focal point; `contain` shows it whole. */
    fit?: 'cover' | 'contain';
    /** A file field use's own crop, cut before the tile's. */
    crop?: ImageEditRect | null;
    /** Name non-image files under their icon. */
    label?: boolean;
    controls?: ('select' | 'drag' | 'replace' | 'adjust' | 'copy' | 'remove')[];
    selected?: boolean;
    /** Keep the controls visible, e.g. while anything is selected. */
    selectionActive?: boolean;
    onSelect?: (checked: boolean) => void;
    onRemove?: () => void;
    onReplace?: () => void;
    /** Open this use's own settings (crop, alt text). */
    onAdjust?: () => void;
    onCopy?: (name: string) => void;
    onRestore?: () => void;
    /** Clicking the tile, under its controls. */
    onOpen?: () => void;
    openLabel?: string;
    dragHandleAttributes?: Record<string, unknown>;
    class?: string;
    /** Overlay, e.g. a badge; positioned by the caller. */
    children?: Snippet;
  } = $props();

  const isImage = $derived(!!file?.mime_type?.startsWith('image/'));
  const isVideo = $derived(!!file?.mime_type?.startsWith('video/'));
  const name = $derived(file?.title || file?.name || '');
  const src = $derived(
    file && isImage
      ? getImage(file.id, {
          width,
          height,
          resize: fit === 'cover' ? 'cover' : 'inside',
          // A stored focal point wins; without one, crop to the busiest
          // region (usually a face) rather than the centre
          position: fit === 'cover' ? 'attention' : undefined,
          crop: crop ?? undefined
        })
      : ''
  );
  const deleted = $derived(!!file?.deleted_at);

  // Tied to the address, so picking another file clears it
  let failedSrc = $state('');
  const failed = $derived(!!src && failedSrc === src);
  const showControls = $derived(selected || selectionActive);

  function stop(e: Event) {
    e.preventDefault();
    e.stopPropagation();
  }

  async function copy() {
    if (onCopy) return onCopy(file?.name ?? '');
    try {
      await navigator.clipboard.writeText(file?.name ?? '');
    } catch {
      // Clipboard unavailable; nothing to do
    }
  }
</script>

{#snippet placeholder(Icon: typeof FileText, text: string)}
  <span class="text-muted-foreground flex size-full flex-col items-center justify-center gap-1 p-2">
    <Icon class="size-6 shrink-0" />
    {#if label && text}
      <span class="max-w-full truncate text-xs">{text}</span>
    {/if}
  </span>
{/snippet}

<div
  class={[
    'group bg-muted relative size-full overflow-hidden rounded-md',
    selected && 'ring-primary ring-2',
    className
  ]}
>
  {#if !file || (isImage && failed)}
    {@render placeholder(ImageOff, m.file_controls_missing())}
  {:else if isImage}
    <img
      {src}
      alt={file.alt ?? ''}
      loading="lazy"
      class={['size-full', fit === 'cover' ? 'object-cover' : 'object-contain']}
      onerror={() => (failedSrc = src)}
    />
  {:else}
    {@render placeholder(
      isVideo ? Video : FileText,
      name || (isVideo ? m.file_controls_video() : m.file_controls_document())
    )}
  {/if}

  {#if onOpen}
    <button
      type="button"
      class="focus-visible:ring-ring absolute inset-0 cursor-pointer rounded-md focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
      aria-label={openLabel}
      title={openLabel}
      onclick={onOpen}
    ></button>
  {/if}

  {@render children?.()}

  {#if deleted}
    {#if onRestore}
      <button
        type="button"
        class="absolute right-2 bottom-2 flex items-center gap-1 rounded bg-black/70 px-2 py-0.5 text-xs font-medium text-white hover:bg-black/85"
        title={m.file_controls_restore_title()}
        onclick={(e) => {
          stop(e);
          onRestore?.();
        }}
      >
        <RotateCcw class="size-3" />
        {m.file_controls_restore()}
      </button>
    {:else}
      <span
        class="absolute right-2 bottom-2 rounded bg-black/70 px-2 py-0.5 text-xs font-medium text-white"
        title={m.file_controls_in_recovery_title()}
      >
        {m.file_controls_in_recovery()}
      </span>
    {/if}
  {/if}

  {#if controls.includes('select')}
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <label
      class={[
        'absolute top-2 left-2 flex cursor-pointer items-center rounded-md bg-black/70 p-2 transition-opacity',
        showControls
          ? 'opacity-100'
          : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100'
      ]}
      onclick={(e) => {
        stop(e);
        onSelect?.(!selected);
      }}
    >
      <Checkbox
        checked={selected}
        aria-label={m.file_controls_select_image()}
        class="pointer-events-none size-4 border-white bg-transparent data-checked:border-white data-checked:bg-white data-checked:text-black dark:bg-transparent dark:data-checked:bg-white"
      />
    </label>
  {/if}

  {#if controls.some((c) => c !== 'select')}
    <div
      class={[
        'absolute top-2 right-2 flex items-center gap-1 rounded-md bg-black/70 p-1 transition-opacity',
        showControls
          ? 'opacity-100'
          : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100'
      ]}
    >
      {#if controls.includes('drag') && file}
        <span
          class="flex cursor-grab rounded p-1 text-white hover:bg-white/20 pointer-coarse:p-2"
          role="button"
          tabindex="0"
          aria-label={m.file_controls_drag_handle()}
          {...dragHandleAttributes}
        >
          <GripVertical class="size-3" />
        </span>
      {/if}
      {#if controls.includes('replace')}
        <button
          type="button"
          class="flex rounded p-1 text-white hover:bg-white/20"
          aria-label={m.file_controls_replace()}
          title={m.file_controls_replace()}
          onclick={(e) => {
            stop(e);
            onReplace?.();
          }}
        >
          <RefreshCw class="size-3" />
        </button>
      {/if}
      {#if controls.includes('adjust') && file && !deleted}
        <button
          type="button"
          class="flex rounded p-1 text-white hover:bg-white/20"
          aria-label={m.file_controls_adjust()}
          title={m.file_controls_adjust()}
          onclick={(e) => {
            stop(e);
            onAdjust?.();
          }}
        >
          <SlidersHorizontal class="size-3" />
        </button>
      {/if}
      {#if controls.includes('copy') && file?.name}
        <button
          type="button"
          class="flex rounded p-1 text-white hover:bg-white/20"
          aria-label={m.file_controls_copy_filename()}
          onclick={(e) => {
            stop(e);
            void copy();
          }}
        >
          <Copy class="size-3" />
        </button>
      {/if}
      {#if controls.includes('remove')}
        <button
          type="button"
          class="flex rounded p-1 text-white hover:bg-white/20"
          aria-label={m.file_controls_remove_image()}
          onclick={(e) => {
            stop(e);
            onRemove?.();
          }}
        >
          <X class="size-3" />
        </button>
      {/if}
    </div>
  {/if}
</div>
