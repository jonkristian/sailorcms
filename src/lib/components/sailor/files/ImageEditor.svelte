<script lang="ts">
  import WakeLoader from 'sailorcms/components/sailor/harbour/WakeLoader.svelte';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import Crop from '@lucide/svelte/icons/crop';
  import Focus from '@lucide/svelte/icons/focus';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import RotateCw from '@lucide/svelte/icons/rotate-cw';
  import FlipHorizontal2 from '@lucide/svelte/icons/flip-horizontal-2';
  import FlipVertical2 from '@lucide/svelte/icons/flip-vertical-2';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import type { ImageEditRect } from 'sailorcms/core/files/image-edits';
  import { FULL_CROP, type ImageEditState } from './image-edit-state.svelte';
  import { m } from '$sailor/i18n';

  /**
   * Editing surface for an `ImageEditState`: the image with crop, rotate,
   * flip and focal point tools, or with `tools="crop"` the crop alone (a file
   * field's per-use crop). Saving is up to the owner of the state.
   */
  let {
    editor,
    src,
    alt = '',
    tools = 'all',
    lockAspect = null,
    disabled = false
  }: {
    editor: ImageEditState;
    /** The image the edits apply to: the upload, or for a per-use crop the edited file. */
    src: string;
    alt?: string;
    tools?: 'all' | 'crop';
    /** Crop aspect (width / height) the crop is held to, with no presets. */
    lockAspect?: number | null;
    disabled?: boolean;
  } = $props();

  type Edges = { l?: boolean; r?: boolean; t?: boolean; b?: boolean };

  const MIN = 0.02;
  const PREVIEW_MAX = 1600;
  const ASPECTS: { label: string; value: number }[] = [
    { label: '1:1', value: 1 },
    { label: '4:3', value: 4 / 3 },
    { label: '3:2', value: 3 / 2 },
    { label: '16:9', value: 16 / 9 },
    { label: '4:5', value: 4 / 5 },
    { label: '9:16', value: 9 / 16 }
  ];
  const HANDLES: { edges: Edges; cursor: string }[] = [
    { edges: { l: true, t: true }, cursor: 'nwse-resize' },
    { edges: { t: true }, cursor: 'ns-resize' },
    { edges: { r: true, t: true }, cursor: 'nesw-resize' },
    { edges: { r: true }, cursor: 'ew-resize' },
    { edges: { r: true, b: true }, cursor: 'nwse-resize' },
    { edges: { b: true }, cursor: 'ns-resize' },
    { edges: { l: true, b: true }, cursor: 'nesw-resize' },
    { edges: { l: true }, cursor: 'ew-resize' }
  ];

  let loadFailed = $state(false);
  let canvas = $state<HTMLCanvasElement>();
  let frame = $state<HTMLDivElement>();

  let drag: { edges: Edges | 'move'; x: number; y: number; start: ImageEditRect } | null = null;
  let placingFocus = false;

  const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

  function toggleTool(tool: 'crop' | 'focus') {
    editor.tool = editor.tool === tool ? 'none' : tool;
  }

  // Canvas drawing is imperative, so it follows the state it depends on.
  // Outside the crop tool the canvas shows the result, cropped.
  $effect(() => {
    if (!canvas || !editor.image) return;
    draw(
      canvas,
      editor.image,
      editor.rotate,
      editor.flipH,
      editor.flipV,
      editor.tool === 'crop' ? FULL_CROP : editor.crop
    );
  });

  function draw(
    target: HTMLCanvasElement,
    img: HTMLImageElement,
    deg: number,
    mirrorH: boolean,
    mirrorV: boolean,
    region: ImageEditRect
  ) {
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const fw = deg % 180 ? h : w;
    const fh = deg % 180 ? w : h;
    const scale = Math.min(1, PREVIEW_MAX / Math.max(fw, fh));

    const full = document.createElement('canvas');
    full.width = Math.round(fw * scale);
    full.height = Math.round(fh * scale);
    const ctx = full.getContext('2d')!;
    // Canvas transforms apply last-call-first: the image is rotated, then
    // flipped, the same order the server renders in.
    if (mirrorH) {
      ctx.translate(full.width, 0);
      ctx.scale(-1, 1);
    }
    if (mirrorV) {
      ctx.translate(0, full.height);
      ctx.scale(1, -1);
    }
    ctx.translate(full.width / 2, full.height / 2);
    ctx.rotate((deg * Math.PI) / 180);
    ctx.drawImage(img, (-w * scale) / 2, (-h * scale) / 2, w * scale, h * scale);

    const sw = region.width * full.width;
    const sh = region.height * full.height;
    target.width = Math.max(1, Math.round(sw));
    target.height = Math.max(1, Math.round(sh));
    target
      .getContext('2d')!
      .drawImage(
        full,
        region.x * full.width,
        region.y * full.height,
        sw,
        sh,
        0,
        0,
        target.width,
        target.height
      );
  }

  function fitAspect(rect: ImageEditRect, edges: Edges): ImageEditRect {
    if (!editor.aspect) return rect;
    const k = (editor.aspect * editor.frameH) / editor.frameW;
    const right = rect.x + rect.width;
    const bottom = rect.y + rect.height;
    let { width, height } = rect;
    if ((edges.t || edges.b) && !(edges.l || edges.r)) width = height * k;
    else height = width / k;
    const maxW = edges.l ? right : 1 - rect.x;
    const maxH = edges.t ? bottom : 1 - rect.y;
    const s = Math.min(1, maxW / width, maxH / height);
    width *= s;
    height *= s;
    return {
      x: edges.l ? right - width : rect.x,
      y: edges.t ? bottom - height : rect.y,
      width,
      height
    };
  }

  function startDrag(event: PointerEvent, edges: Edges | 'move') {
    if (!frame || disabled) return;
    event.preventDefault();
    event.stopPropagation();
    frame.setPointerCapture(event.pointerId);
    drag = { edges, x: event.clientX, y: event.clientY, start: editor.crop };
  }

  function setFocusFrom(event: PointerEvent) {
    if (!frame) return;
    const box = frame.getBoundingClientRect();
    editor.focus = {
      x: clamp((event.clientX - box.left) / box.width, 0, 1),
      y: clamp((event.clientY - box.top) / box.height, 0, 1)
    };
  }

  function onPointerDown(event: PointerEvent) {
    if (!frame || !editor.image || editor.tool !== 'focus' || disabled) return;
    event.preventDefault();
    frame.setPointerCapture(event.pointerId);
    placingFocus = true;
    setFocusFrom(event);
  }

  function onPointerMove(event: PointerEvent) {
    if (placingFocus) return setFocusFrom(event);
    if (!drag || !frame) return;
    const box = frame.getBoundingClientRect();
    const dx = (event.clientX - drag.x) / box.width;
    const dy = (event.clientY - drag.y) / box.height;
    const s = drag.start;
    if (drag.edges === 'move') {
      editor.crop = {
        ...s,
        x: clamp(s.x + dx, 0, 1 - s.width),
        y: clamp(s.y + dy, 0, 1 - s.height)
      };
      return;
    }
    const e = drag.edges;
    let l = s.x;
    let t = s.y;
    let r = s.x + s.width;
    let b = s.y + s.height;
    if (e.l) l = clamp(l + dx, 0, r - MIN);
    if (e.r) r = clamp(r + dx, l + MIN, 1);
    if (e.t) t = clamp(t + dy, 0, b - MIN);
    if (e.b) b = clamp(b + dy, t + MIN, 1);
    editor.crop = fitAspect({ x: l, y: t, width: r - l, height: b - t }, e);
  }

  function onPointerUp() {
    drag = null;
    placingFocus = false;
  }

  function handleStyle(edges: Edges, cursor: string) {
    const left = edges.l ? '0%' : edges.r ? '100%' : '50%';
    const top = edges.t ? '0%' : edges.b ? '100%' : '50%';
    return `left: ${left}; top: ${top}; cursor: ${cursor};`;
  }
</script>

<div class="flex min-w-0 flex-col gap-3">
  <div
    class="bg-muted/40 flex min-h-48 items-center justify-center overflow-hidden rounded-lg border p-2 dark:bg-zinc-100"
  >
    {#if loadFailed}
      <p class="text-muted-foreground text-hint">{m.image_editor_load_failed()}</p>
    {:else}
      {#if !editor.image}
        <WakeLoader class="size-6" />
      {/if}
      <div
        bind:this={frame}
        class={[
          'relative inline-block touch-none overflow-hidden select-none',
          { hidden: !editor.image, 'cursor-crosshair': editor.tool === 'focus' }
        ]}
        role="application"
        aria-label={alt}
        onpointerdown={onPointerDown}
        onpointermove={onPointerMove}
        onpointerup={onPointerUp}
        onpointercancel={onPointerUp}
      >
        <canvas bind:this={canvas} class="block h-auto max-h-[60vh] w-auto max-w-full"></canvas>

        {#if editor.tool === 'crop'}
          {const c = $derived(editor.crop)}
          <div
            class="absolute cursor-move border border-white/90 shadow-[0_0_0_9999px_rgb(0_0_0/0.5)]"
            style="left: {c.x * 100}%; top: {c.y * 100}%; width: {c.width *
              100}%; height: {c.height * 100}%;"
            role="presentation"
            onpointerdown={(e) => startDrag(e, 'move')}
          >
            <div class="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
              {#each { length: 9 }, i (i)}
                <div class="border border-white/20"></div>
              {/each}
            </div>
            {#each HANDLES as handle, i (i)}
              <div
                class="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-sm border border-black/40 bg-white"
                style={handleStyle(handle.edges, handle.cursor)}
                role="presentation"
                onpointerdown={(e) => startDrag(e, handle.edges)}
              ></div>
            {/each}
          </div>
        {:else if editor.tool === 'focus' && editor.focus}
          <div
            class="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.5)]"
            style="left: {editor.focus.x * 100}%; top: {editor.focus.y * 100}%;"
          >
            <div class="absolute inset-[7px] rounded-full bg-white"></div>
          </div>
        {/if}
      </div>
    {/if}
  </div>

  <img
    {src}
    alt=""
    class="hidden"
    onload={(e) => {
      editor.image = e.currentTarget as HTMLImageElement;
      if (lockAspect) editor.lockAspect(lockAspect);
    }}
    onerror={() => (loadFailed = true)}
  />

  {#if tools === 'all'}
    <div class="flex flex-wrap items-center gap-1">
      <Button
        size="sm"
        variant={editor.tool === 'crop' ? 'secondary' : 'ghost'}
        aria-pressed={editor.tool === 'crop'}
        onclick={() => toggleTool('crop')}
        {disabled}
      >
        <Crop />
        {m.image_editor_crop()}
      </Button>
      <Button
        size="sm"
        variant={editor.tool === 'focus' ? 'secondary' : 'ghost'}
        aria-pressed={editor.tool === 'focus'}
        onclick={() => toggleTool('focus')}
        {disabled}
      >
        <Focus />
        {m.image_editor_focus()}
      </Button>
      <div class="bg-border mx-1 h-5 w-px"></div>
      <Button
        size="icon-sm"
        variant="ghost"
        title={m.image_editor_rotate_left()}
        aria-label={m.image_editor_rotate_left()}
        onclick={() => editor.rotateBy(-1)}
        {disabled}
      >
        <RotateCcw />
      </Button>
      <Button
        size="icon-sm"
        variant="ghost"
        title={m.image_editor_rotate_right()}
        aria-label={m.image_editor_rotate_right()}
        onclick={() => editor.rotateBy(1)}
        {disabled}
      >
        <RotateCw />
      </Button>
      <Button
        size="icon-sm"
        variant={editor.flipH ? 'secondary' : 'ghost'}
        title={m.image_editor_flip_h()}
        aria-label={m.image_editor_flip_h()}
        aria-pressed={editor.flipH}
        onclick={() => editor.flip('h')}
        {disabled}
      >
        <FlipHorizontal2 />
      </Button>
      <Button
        size="icon-sm"
        variant={editor.flipV ? 'secondary' : 'ghost'}
        title={m.image_editor_flip_v()}
        aria-label={m.image_editor_flip_v()}
        aria-pressed={editor.flipV}
        onclick={() => editor.flip('v')}
        {disabled}
      >
        <FlipVertical2 />
      </Button>
      <Button
        size="sm"
        variant="ghost"
        class="ml-auto"
        onclick={() => editor.reset()}
        disabled={disabled || Object.keys(editor.edits).length === 0}
      >
        <Undo2 />
        {m.image_editor_reset()}
      </Button>
    </div>
  {/if}

  {#if editor.tool === 'crop' && !lockAspect}
    <div class="flex flex-wrap items-center gap-1">
      <Button
        size="xs"
        variant={editor.aspect === null ? 'secondary' : 'ghost'}
        onclick={() => editor.setAspect(null)}
        {disabled}
      >
        {m.image_editor_aspect_free()}
      </Button>
      {#each ASPECTS as preset (preset.label)}
        <Button
          size="xs"
          variant={editor.aspect === preset.value ? 'secondary' : 'ghost'}
          onclick={() => editor.setAspect(preset.value)}
          {disabled}
        >
          {preset.label}
        </Button>
      {/each}
    </div>
  {:else if editor.tool === 'focus'}
    <div class="flex flex-wrap items-center gap-2">
      <p class="text-muted-foreground text-hint">{m.image_editor_focus_hint()}</p>
      {#if editor.focus}
        <Button size="xs" variant="ghost" onclick={() => (editor.focus = null)} {disabled}>
          {m.image_editor_focus_clear()}
        </Button>
      {/if}
    </div>
  {/if}
</div>
