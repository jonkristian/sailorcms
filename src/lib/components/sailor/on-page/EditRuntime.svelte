<script lang="ts">
  import './EditRuntime.css';
  import { onMount, untrack } from 'svelte';
  import { refreshAll } from '$app/navigation';
  import { saveEditField } from 'sailorcms/remote/edit.remote';
  import { m } from '$sailor/i18n';
  import { InlineSession, fieldInfo, storedValue, type FieldInfo } from './inline-session';
  import ShadowUi from './ShadowUi.svelte';
  import PickFiles from './PickFiles.svelte';
  import EditChrome, { type Box, type Offered, type Toast } from './EditChrome.svelte';
  import { isChoiceType } from 'sailorcms/core/edit/edit-ref';

  let session = $state<InlineSession | null>(null);
  let sessionBox = $state<Box | null>(null);
  let busy = $state(false);
  let hovered = $state<HTMLElement | null>(null);
  // The badge's field menu is open: the badge stays with its block until it closes
  let menuOpen = false;
  let hoveredBox = $state<Box | null>(null);
  // A field the page doesn't show, being filled in from the badge, in a panel by its block
  let adding = $state<{ anchor: HTMLElement; info: FieldInfo } | null>(null);
  let addingBox = $state<Box | null>(null);
  // An image field whose picker is open, `added` when it came from the badge. For
  // one image of several (`info.item`) it picks just that image.
  let picking = $state<{ info: FieldInfo; added: boolean } | null>(null);
  // One image of several under the pointer, for its toolbar
  let hoveredItem = $state<HTMLElement | null>(null);
  let hoveredItemBox = $state<Box | null>(null);
  // An image being dragged to another place: where it would land, and the line showing it
  let drag = $state<{
    info: FieldInfo;
    src: string;
    x: number;
    y: number;
    to: number | null;
    line: { top: number; left: number; width: number; height: number } | null;
  } | null>(null);
  // A select, boolean or date field being set, by its element or, when added, its block
  let choosing = $state<{ info: FieldInfo; anchor: HTMLElement; added: boolean } | null>(null);
  let choosingBox = $state<Box | null>(null);
  let toast = $state<Toast | null>(null);
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  // Bumped on every editor transaction so the toolbar's active states follow the caret
  let tick = $state(0);

  function box(el: Element): Box {
    const r = el.getBoundingClientRect();
    return { top: r.top, left: r.left, width: r.width, bottom: r.bottom };
  }

  function measure() {
    addingBox = adding?.anchor.isConnected ? box(adding.anchor) : null;
    sessionBox = session && !adding ? box(session.surface) : null;
    hoveredBox = hovered?.isConnected ? box(hovered) : null;
    hoveredItemBox = hoveredItem?.isConnected ? box(hoveredItem) : null;
    choosingBox = choosing?.anchor.isConnected ? box(choosing.anchor) : null;
  }

  function onPage(key: string, field: string): boolean {
    return !!document.querySelector(
      `[data-sailor-edit="${CSS.escape(key)}"][data-sailor-field="${CSS.escape(field)}"]`
    );
  }

  /** Fields of the hovered block that the page has no element for, empty or not. */
  const offered = $derived.by((): Offered[] => {
    const key = hovered?.dataset.sailorEdit;
    const raw = hovered?.dataset.sailorOffered;
    if (!key || !raw) return [];
    try {
      return (JSON.parse(raw) as Offered[]).filter((item) => !onPage(key, item.field));
    } catch {
      return [];
    }
  });

  function showToast(next: Toast) {
    clearTimeout(toastTimer);
    toast = next;
    toastTimer = setTimeout(() => (toast = null), next.undo ? 8000 : 4000);
  }

  async function write(info: FieldInfo, value: string | string[]) {
    const { key, field, owner } = info;
    const result = await saveEditField({ key, field, value, owner });
    if (!result.success) throw new Error(result.error);
    await refreshAll();
  }

  function begin(next: InlineSession) {
    // Capture, so saving with Ctrl+Enter wins over the editor's own line break
    next.surface.addEventListener('keydown', onKeydown, true);
    next.editor?.on('transaction', () => {
      tick++;
      measure();
    });
    next.surface.addEventListener('input', measure);
    session = next;
    measure();
  }

  function start(el: HTMLElement, at: { x: number; y: number }) {
    const info = fieldInfo(el);
    if (!info) return;
    if (info.type === 'file') pick(info, false);
    else if (isChoiceType(info.type)) choose(info, el, false);
    else begin(InlineSession.inPlace(el, info, at));
  }

  function startAdding(anchor: HTMLElement, item: Offered) {
    const key = anchor.dataset.sailorEdit;
    if (!key) return;
    const info: FieldInfo = {
      key,
      field: item.field,
      type: item.type,
      original: item.value ?? (item.type === 'file' ? '[]' : ''),
      label: item.label,
      multiple: !!item.multiple,
      marks: item.marks,
      options: item.options,
      owner: anchor.dataset.sailorOwner
    };
    clearTimeout(leaving);
    menuOpen = false;
    hovered = null;
    if (info.type === 'file') {
      pick(info, true);
      return;
    }
    if (isChoiceType(info.type)) {
      choose(info, anchor, true);
      return;
    }
    adding = { anchor, info };
    measure();
  }

  /** The panel's editing box is in place: the field is edited there. */
  function onsurface(surface: HTMLElement) {
    untrack(() => {
      if (adding && !session) begin(InlineSession.inPanel(surface, adding.info));
    });
  }

  function pick(info: FieldInfo, added: boolean) {
    picking = { info, added };
  }

  function choose(info: FieldInfo, anchor: HTMLElement, added: boolean) {
    choosing = { info, anchor, added };
    measure();
  }

  function chosen(value: string) {
    const current = choosing;
    choosing = null;
    if (current) saveValue(current.info, value, current.added);
  }

  /** An image field's ids now; one image of several is swapped or taken out. */
  function withItem(info: FieldInfo, replacement: string | null): string[] {
    const ids = [...(storedValue(info) as string[])];
    if (!info.item || info.item.index < 0) return ids;
    if (replacement) ids.splice(info.item.index, 1, replacement);
    else ids.splice(info.item.index, 1);
    return ids;
  }

  function savePicked(ids: string[]) {
    const current = picking;
    picking = null;
    if (!current) return;
    const { info, added } = current;
    saveValue(info, info.item ? withItem(info, ids[0] ?? null) : ids, added);
  }

  /** Save a value set in one go: picked images, or a choice. */
  async function saveValue(info: FieldInfo, value: string | string[], added = false) {
    if (busy || JSON.stringify(value) === JSON.stringify(storedValue(info))) return;
    busy = true;
    try {
      await write(info, value);
      showToast({
        message:
          // A choice often shapes the layout rather than showing as text
          added && value.length && !isChoiceType(info.type) && !onPage(info.key, info.field)
            ? m.edit_inline_saved_not_shown({ field: info.label })
            : m.edit_inline_saved(),
        undo: () => undo(info)
      });
    } catch (error) {
      showToast({
        message: m.edit_inline_failed({ error: (error as Error).message }),
        error: true
      });
    } finally {
      busy = false;
    }
  }

  /** The hovered image as a field to change; `whole` for the field rather than the one image. */
  function hoveredInfo(whole = false): FieldInfo | null {
    const info = hoveredItem ? fieldInfo(hoveredItem) : null;
    if (!info || !whole) return info;
    return { ...info, item: undefined, multiple: true };
  }

  function siblings(info: FieldInfo): HTMLElement[] {
    return [
      ...document.querySelectorAll<HTMLElement>(
        `[data-sailor-edit="${CSS.escape(info.key)}"][data-sailor-field="${CSS.escape(info.field)}"][data-sailor-item]`
      )
    ];
  }

  function startDrag(event: PointerEvent) {
    const info = hoveredInfo();
    if (!info?.item || !hoveredItem || busy) return;
    event.preventDefault();
    const img = hoveredItem.querySelector('img');
    drag = {
      info,
      src: img?.currentSrc || img?.src || '',
      x: event.clientX,
      y: event.clientY,
      to: null,
      line: null
    };
    document.documentElement.classList.add('sailor-dragging');
    window.addEventListener('pointermove', onDragMove);
    window.addEventListener('pointerup', onDragEnd);
    window.addEventListener('keydown', onDragKey, true);
  }

  function onDragMove(event: PointerEvent) {
    if (!drag) return;
    drag.x = event.clientX;
    drag.y = event.clientY;
    const items = siblings(drag.info);
    const over = document
      .elementsFromPoint(event.clientX, event.clientY)
      .map((node) => node.closest<HTMLElement>('[data-sailor-item]'))
      .find((node): node is HTMLElement => !!node && items.includes(node));
    if (!over) {
      drag.to = null;
      drag.line = null;
      return;
    }
    const r = over.getBoundingClientRect();
    // Side by side when another image shares the row, one above the other otherwise
    const across = items.some(
      (other) =>
        other !== over && Math.abs(other.getBoundingClientRect().top - r.top) < r.height / 2
    );
    const before = across
      ? event.clientX < r.left + r.width / 2
      : event.clientY < r.top + r.height / 2;
    drag.to = Number(over.dataset.sailorIndex) + (before ? 0 : 1);
    drag.line = across
      ? { left: (before ? r.left : r.right) - 2, top: r.top, width: 4, height: r.height }
      : { left: r.left, top: (before ? r.top : r.bottom) - 2, width: r.width, height: 4 };
  }

  function stopDrag() {
    drag = null;
    document.documentElement.classList.remove('sailor-dragging');
    window.removeEventListener('pointermove', onDragMove);
    window.removeEventListener('pointerup', onDragEnd);
    window.removeEventListener('keydown', onDragKey, true);
  }

  function onDragEnd() {
    const current = drag;
    stopDrag();
    if (!current?.info.item || current.to === null) return;
    const from = current.info.item.index;
    const to = current.to > from ? current.to - 1 : current.to;
    if (to === from) return;
    const ids = [...(storedValue(current.info) as string[])];
    const [moved] = ids.splice(from, 1);
    ids.splice(to, 0, moved);
    saveValue({ ...current.info, item: undefined }, ids);
  }

  function onDragKey(event: KeyboardEvent) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    stopDrag();
  }

  function end() {
    session?.close();
    session = null;
    adding = null;
    measure();
  }

  async function finish(commit: boolean) {
    const current = session;
    if (!current || busy) return;
    if (!commit || !current.changed) {
      end();
      return;
    }

    const { info } = current;
    const value = current.value();
    busy = true;
    current.setBusy(true);
    try {
      await write(info, value);
      const label = adding?.info.label;
      end();
      showToast({
        message:
          label && !onPage(info.key, info.field)
            ? m.edit_inline_saved_not_shown({ field: label })
            : m.edit_inline_saved(),
        undo: () => undo(info)
      });
    } catch (error) {
      current.setBusy(false);
      showToast({
        message: m.edit_inline_failed({ error: (error as Error).message }),
        error: true
      });
    } finally {
      busy = false;
      measure();
    }
  }

  async function undo(info: FieldInfo) {
    toast = null;
    busy = true;
    try {
      await write(info, storedValue(info));
      showToast({ message: m.edit_inline_undone() });
    } catch (error) {
      showToast({
        message: m.edit_inline_failed({ error: (error as Error).message }),
        error: true
      });
    } finally {
      busy = false;
    }
  }

  function onKeydown(event: KeyboardEvent) {
    if (!session) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      finish(false);
    } else if (event.key === 'Enter') {
      const multiline = session.info.type === 'textarea' || session.info.type === 'wysiwyg';
      if (!multiline || event.metaKey || event.ctrlKey) {
        event.preventDefault();
        event.stopImmediatePropagation();
        finish(true);
      }
    }
  }

  function onChoiceKey(event: KeyboardEvent) {
    if (!choosing || event.key !== 'Escape') return;
    event.preventDefault();
    choosing = null;
  }

  /** The shadow roots of ShadowUi, our own controls, which the page handlers leave alone. */
  const OWN_UI = '[data-sailor-ui]';

  function onClick(event: MouseEvent) {
    const target = event.target as Element | null;
    if (!target || target.closest(OWN_UI)) return;
    if (session && session.surface.contains(target)) return;
    if (choosing) {
      // A click outside the chooser closes it, and does nothing else
      event.preventDefault();
      event.stopPropagation();
      choosing = null;
      return;
    }

    const field = target.closest<HTMLElement>('[data-sailor-field]');
    if (session) {
      // A click outside the field being edited saves it; a click on another field waits for that
      if (field) {
        event.preventDefault();
        event.stopPropagation();
      }
      finish(true);
      return;
    }
    if (!field || busy || picking) return;
    event.preventDefault();
    event.stopPropagation();
    // A tap has no hover: the first on one image of several shows its toolbar, the next replaces it
    if (touched && field.dataset.sailorItem && armed !== field) {
      armed = field;
      hover(field.closest<HTMLElement>('[data-sailor-label]'), field);
      return;
    }
    armed = null;
    start(field, { x: event.clientX, y: event.clientY });
  }

  // Whether the last press was a touch, and the image a tap has shown the toolbar for
  let touched = false;
  let armed: HTMLElement | null = null;

  function onPointerDown(event: PointerEvent) {
    touched = event.pointerType === 'touch';
  }

  // Leaving a block waits a moment before its badge goes, so the pointer can
  // cross whatever lies between the block and the badge; reaching the badge,
  // or coming back, keeps it
  const LEAVE_DELAY = 250;
  let leaving: ReturnType<typeof setTimeout> | undefined;

  function hover(block: HTMLElement | null, item: HTMLElement | null) {
    hovered = block;
    hoveredItem = item;
    measure();
  }

  function onPointerOver(event: PointerEvent) {
    const target = event.target as Element | null;
    if (!target || menuOpen) return;
    if (target.closest(OWN_UI)) {
      clearTimeout(leaving);
      return;
    }
    const block = target.closest<HTMLElement>('[data-sailor-label]');
    const item = target.closest<HTMLElement>('[data-sailor-item]');
    clearTimeout(leaving);
    if (block === hovered) {
      if (item !== hoveredItem) hover(block, item);
    } else if (hovered) {
      leaving = setTimeout(() => hover(block, item), LEAVE_DELAY);
    } else {
      hover(block, item);
    }
  }

  onMount(() => {
    const root = document.documentElement;
    root.classList.add('sailor-editing');
    document.addEventListener('click', onClick, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('pointerover', onPointerOver);
    document.addEventListener('keydown', onChoiceKey);
    window.addEventListener('scroll', measure, { passive: true, capture: true });
    window.addEventListener('resize', measure);
    return () => {
      root.classList.remove('sailor-editing');
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('pointerover', onPointerOver);
      document.removeEventListener('keydown', onChoiceKey);
      window.removeEventListener('scroll', measure, { capture: true });
      window.removeEventListener('resize', measure);
      clearTimeout(toastTimer);
      clearTimeout(leaving);
      stopDrag();
      end();
    };
  });
</script>

<ShadowUi
  component={EditChrome}
  props={{
    busy,
    badge:
      hovered && hoveredBox && !session && !picking && !choosing
        ? {
            box: hoveredBox,
            label: hovered.dataset.sailorLabel ?? '',
            offered,
            admin: hovered.dataset.sailorAdmin
          }
        : null,
    onoffer: (item: Offered) => hovered && startAdding(hovered, item),
    onmenu: (open: boolean) => (menuOpen = open),
    item: hoveredItem && !session && !picking && !drag && hoveredInfo() ? hoveredItemBox : null,
    ondrag: startDrag,
    onreplace: () => {
      const info = hoveredInfo();
      if (info) pick(info, false);
    },
    onremove: () => {
      const info = hoveredInfo();
      if (info) saveValue(info, withItem(info, null));
    },
    oneditall: () => {
      const whole = hoveredInfo(true);
      if (whole) pick(whole, false);
    },
    panel: adding && addingBox ? { box: addingBox, label: adding.info.label } : null,
    onsurface,
    editing: session
      ? {
          box: sessionBox,
          type: session.info.type,
          editor: session.editor,
          marks: session.inline ? session.info.marks : undefined,
          tick
        }
      : null,
    onsave: () => finish(true),
    oncancel: () => (session ? finish(false) : end()),
    choice:
      choosing && choosingBox && isChoiceType(choosing.info.type)
        ? {
            box: choosingBox,
            type: choosing.info.type,
            label: choosing.info.label,
            value: choosing.info.original,
            options: choosing.info.options
          }
        : null,
    onchoose: chosen,
    toast
  }}
/>

{#if drag}
  <div class="sailor-edit-cover"></div>
  {#if drag.line}
    <div
      class="sailor-edit-drop"
      style:top="{drag.line.top}px"
      style:left="{drag.line.left}px"
      style:width="{drag.line.width}px"
      style:height="{drag.line.height}px"
    ></div>
  {/if}
  {#if drag.src}
    <img
      class="sailor-edit-ghost"
      src={drag.src}
      alt=""
      style:top="{drag.y}px"
      style:left="{drag.x}px"
    />
  {/if}
{/if}

{#if picking}
  <!-- Its own layer, above the site widget's button -->
  <div style:position="relative" style:z-index="10004">
    <ShadowUi
      component={PickFiles}
      props={{
        multiple: picking.info.multiple && !picking.info.item,
        value: picking.info.item ? [picking.info.item.id] : (storedValue(picking.info) as string[]),
        onclose: savePicked
      }}
    />
  </div>
{/if}
