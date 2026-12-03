<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus';
  import X from '@lucide/svelte/icons/x';
  import GripVertical from '@lucide/svelte/icons/grip-vertical';
  import IconAction from './IconAction.svelte';
  import CountPill from '../CountPill.svelte';
  import { m } from '$sailor/i18n';
  import { keyLabel } from 'sailorcms/core/ui/keys';
  import type { BlockFocus } from './block-focus.svelte';
  import { DETAILS_ID, type RouteStop } from './blocks';
  import DropMarker from '../dnd/DropMarker.svelte';
  import type { Snippet } from 'svelte';

  /**
   * The page's blocks as stops on a route. Clicking a stop, or a group's label, narrows
   * the editor to just that, and clicking it again shows every block; Ctrl or Cmd adds
   * to what shows, Shift adds a range. A plus on the line adds a block after a stop, or
   * after a group. With `onMove`, blocks can be dragged along the route: onto a block's
   * upper or lower half, a group's label (first in the group), or the space around a
   * group's box. A group drags by its label, with its blocks, to before or after another
   * stop or group outside it.
   */
  let {
    stops,
    focus,
    active = null,
    onOpen,
    onInsert,
    onMove,
    onClose,
    tools
  }: {
    stops: RouteStop[];
    focus: BlockFocus;
    active?: string | null;
    onOpen: (id: string) => void;
    /** Add a block after the stop at this index; `outside` puts it after the stop's group. */
    onInsert: (index: number, outside?: boolean) => void;
    /** Move a block or group before or after a stop or group, or a block first into a group. */
    onMove?: (id: string, target: string, where: 'before' | 'after' | 'into') => void;
    /** Hides the route; adds a close button beside its title. */
    onClose?: () => void;
    /** Controls beside the route's title, e.g. removing the focused blocks. */
    tools?: Snippet;
  } = $props();

  // From a stop's left edge to the route line, which its number sits on
  const LINE = -31;
  const add = keyLabel('Ctrl');

  type Numbered = RouteStop & { index: number };

  const order = $derived(stops.map((s) => s.id));
  const focused = $derived(stops.filter((s) => focus.has(s.id)).length);

  function pick(ids: string[], e: MouseEvent) {
    focus.pick(ids, order, { add: e.ctrlKey || e.metaKey, range: e.shiftKey });
    if (ids.length === 1 && focus.has(ids[0])) onOpen(ids[0]);
  }

  // One plus follows the pointer down the route, sliding to the gap nearest it, so it
  // never blinks out crossing from one stop to the next. The per-slot buttons below
  // stay for the keyboard.
  const GAP = 24;
  let routeEl: HTMLOListElement | undefined = $state();
  let slot = $state<{ index: number; outside: boolean; y: number; label: string } | null>(null);
  let pointing = $state(false);

  // Dragging a block along the route
  type Where = 'before' | 'after' | 'into';
  let dragging = $state<string | null>(null);
  let over = $state<{ id: string; where: Where } | null>(null);

  const groupIds = $derived(new Set(stops.flatMap((s) => (s.group ? [s.group] : []))));
  const draggingGroup = $derived(!!dragging && groupIds.has(dragging));

  function startDrag(e: DragEvent, id: string) {
    if (!onMove || !e.dataTransfer) return;
    e.stopPropagation();
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
    dragging = id;
    pointing = false;
  }

  function endDrag() {
    dragging = null;
    over = null;
  }

  /** Over a target: `into` as given, else the half of it the pointer is in. */
  function dragOver(e: DragEvent, id: string, into = false) {
    if (!dragging || dragging === id) return;
    let el = e.currentTarget as HTMLElement;
    if (draggingGroup) {
      // Groups don't nest: over a block in a group, the target is that whole group
      const inGroup = stops.find((s) => s.id === id)?.group;
      if (inGroup === dragging) return;
      if (inGroup) id = inGroup;
      // Halves of the whole group, wherever in it the pointer is
      if (groupIds.has(id)) el = el.closest<HTMLElement>('[data-outside]') ?? el;
      into = false;
    }
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    const box = el.getBoundingClientRect();
    const where: Where = into
      ? 'into'
      : id === DETAILS_ID || e.clientY > box.top + box.height / 2
        ? 'after'
        : 'before';
    if (over?.id !== id || over.where !== where) over = { id, where };
  }

  /** In a gap between stops: keep the place last shown, so dropping there still lands. */
  function holdOver(e: DragEvent) {
    if (!dragging) return;
    e.preventDefault();
    e.stopPropagation();
  }

  function drop(e: DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (dragging && over) onMove?.(dragging, over.id, over.where);
    endDrag();
  }

  function trackSlot(e: PointerEvent) {
    if (!routeEl || dragging) return;
    const top = routeEl.getBoundingClientRect().top;
    const y = e.clientY - top;
    const numbers = [...routeEl.querySelectorAll<HTMLElement>('[data-number]')];
    // Centred on the route line between two numbers, whatever a stop's summary adds
    // below its title. The last stop in a group sits between its number and the box's
    // edge, and "after the group" between that edge and the next number, so the two
    // never land on the same spot.
    function slotY(el: HTMLElement) {
      const box = el.dataset.outside !== undefined && el.querySelector('[data-group-box]');
      if (box) {
        const edge = box.getBoundingClientRect().bottom;
        const next =
          numbers[
            numbers.indexOf([...box.querySelectorAll<HTMLElement>('[data-number]')].at(-1)!) + 1
          ];
        return (next ? (edge + next.getBoundingClientRect().top) / 2 : edge + GAP / 2) - top;
      }
      const number = el.querySelector<HTMLElement>('[data-number]')!;
      const above = number.getBoundingClientRect().bottom;
      const inBox = el.closest<HTMLElement>('[data-group-box]');
      const lastInBox = inBox && [...inBox.querySelectorAll('[data-number]')].at(-1) === number;
      const next = numbers[numbers.indexOf(number) + 1];
      const below = lastInBox
        ? inBox.getBoundingClientRect().bottom
        : next
          ? next.getBoundingClientRect().top
          : above + GAP;
      return (above + below) / 2 - top;
    }
    // The gap below the stop the pointer is on, or the gap it's in
    const slots = [...routeEl.querySelectorAll<HTMLElement>('[data-slot]')]
      .map((el) => ({
        index: Number(el.dataset.slot),
        outside: el.dataset.outside !== undefined,
        y: slotY(el),
        label: el.dataset.label ?? ''
      }))
      .sort((a, b) => a.y - b.y);
    slot = slots.find((each) => each.y >= y - GAP / 2) ?? slots.at(-1) ?? null;
    pointing = !!slot;
  }

  // Consecutive stops in the same group become one segment
  const segments = $derived.by(() => {
    const out: { group: string | null; stops: Numbered[] }[] = [];
    stops.forEach((stop, index) => {
      const last = out.at(-1);
      if (stop.group && last?.group === stop.group) last.stops.push({ ...stop, index });
      else out.push({ group: stop.group, stops: [{ ...stop, index }] });
    });
    return out;
  });
</script>

{#snippet plus(label: string, onclick: () => void)}
  <!-- For the keyboard: on the route line, centred in the gap below what it adds after -->
  <button
    type="button"
    {onclick}
    aria-label={label}
    title={label}
    style:left="{LINE}px"
    class="bg-background border-primary text-primary absolute -bottom-[22px] z-10 flex size-5 items-center justify-center rounded-full border opacity-0 focus-visible:opacity-100"
  >
    <Plus class="size-3.5" />
  </button>
{/snippet}

{#snippet stopItem(stop: Numbered)}
  {@const on = focus.has(stop.id)}
  {@const current = !focus.active && active === stop.id}
  {@const dim = focus.active && !on}
  {@const movable = !!onMove && stop.id !== DETAILS_ID}
  <li
    class={[
      'group/stop relative flex items-start gap-2',
      movable && 'cursor-grab active:cursor-grabbing',
      dragging === stop.id && 'opacity-40'
    ]}
    data-slot={stop.index}
    data-label={m.editor_route_insert({ name: stop.name })}
    draggable={movable ? 'true' : undefined}
    ondragstart={movable ? (e) => startDrag(e, stop.id) : undefined}
    ondragend={endDrag}
    ondragover={(e) => dragOver(e, stop.id)}
    ondrop={drop}
  >
    {#if over?.id === stop.id}
      <DropMarker class={over.where === 'before' ? '-top-3' : '-bottom-3'} />
    {/if}
    <span
      aria-hidden="true"
      data-number
      style:left="{LINE}px"
      class={[
        'absolute top-0 flex size-5 items-center justify-center rounded-full border text-[11px] font-semibold tabular-nums',
        current || on
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-muted-foreground/50 bg-background text-muted-foreground',
        dim && 'opacity-55'
      ]}
    >
      {stop.index + 1}
    </span>
    <div class={['min-w-0 flex-1', dim && 'opacity-55']}>
      <button
        type="button"
        onclick={(e) => pick([stop.id], e)}
        draggable={movable ? 'true' : undefined}
        aria-pressed={on}
        aria-current={current ? 'step' : undefined}
        title={m.editor_route_focus_toggle({ add })}
        class={[
          'hover:text-primary block max-w-full truncate text-left text-sm font-semibold',
          (current || on) && 'text-primary'
        ]}
      >
        {stop.name}
      </button>
      {#if stop.summary}
        <p class="text-muted-foreground truncate text-xs">{stop.summary}</p>
      {/if}
    </div>
    {#if movable && !dragging}
      <!-- A hint that the stop can be dragged; the whole row is the handle -->
      <GripVertical
        aria-hidden="true"
        class="text-muted-foreground size-4 shrink-0 self-center opacity-0 transition-opacity group-hover/stop:opacity-100"
      />
    {/if}
    {@render plus(m.editor_route_insert({ name: stop.name }), () => onInsert(stop.index))}
  </li>
{/snippet}

<nav aria-label={m.editor_route_title()} class="flex flex-col gap-3">
  <div class="flex items-start gap-1">
    <!-- The title stays, and the line under it keeps two lines' room whichever it
         says, so focusing never moves the route -->
    <div class="flex min-w-0 flex-1 flex-col gap-0.5">
      <span class="text-sm font-semibold">{m.editor_route_title()}</span>
      <p class="text-muted-foreground min-h-[2lh] text-[13px]">
        {#if focus.active}
          {m.editor_route_focusing({ count: focused, total: stops.length })}
          <button
            type="button"
            class="text-primary font-semibold hover:underline"
            onclick={() => focus.clear()}
          >
            {m.editor_route_show_all()}
          </button>
        {:else}
          {m.editor_route_hint()}
        {/if}
      </p>
    </div>
    {@render tools?.()}
    {#if onClose}
      <IconAction icon={X} label={m.editor_route_hide()} onclick={onClose} />
    {/if}
  </div>

  <!-- One route line with every block numbered on it. A group is a tinted box around
       its blocks, pulled left by its own padding so titles line up either way -->
  <ol
    bind:this={routeEl}
    class="border-border relative ml-2.5 flex flex-col gap-6 border-l border-dashed pb-6 pl-5"
    onpointermove={trackSlot}
    onpointerleave={() => (pointing = false)}
    ondragover={holdOver}
    ondrop={drop}
    ondragleave={(e) => {
      if (!routeEl?.contains(e.relatedTarget as Node | null)) over = null;
    }}
  >
    {#each segments as segment (segment.group ?? segment.stops[0].id)}
      {#if segment.group}
        {@const ids = segment.stops.map((s) => s.id)}
        {@const all = ids.every((id) => focus.has(id))}
        {@const last = segment.stops[segment.stops.length - 1]}
        <li
          class={['relative', dragging === segment.group && 'opacity-40']}
          data-slot={last.index}
          data-outside=""
          data-label={m.editor_route_insert_group()}
          ondragover={(e) => dragOver(e, segment.group!)}
          ondrop={drop}
        >
          {#if over?.id === segment.group && over.where !== 'into'}
            <DropMarker class={over.where === 'before' ? '-top-3' : '-bottom-3'} />
          {/if}
          <div
            data-group-box
            class="bg-muted/60 relative -ml-2 flex flex-col gap-6 rounded-lg pt-1.5 pr-1.5 pb-6 pl-2"
          >
            {#if over?.id === segment.group && over.where === 'into'}
              <DropMarker inside />
            {/if}
            <!-- The label is the group's handle -->
            <div
              class={[
                'group/label flex items-center gap-2',
                onMove && 'cursor-grab active:cursor-grabbing'
              ]}
              role="presentation"
              draggable={onMove ? 'true' : undefined}
              ondragstart={(e) => startDrag(e, segment.group!)}
              ondragend={endDrag}
              ondragover={(e) => dragOver(e, segment.group!, true)}
              ondrop={drop}
            >
              <button
                type="button"
                class={[
                  'hover:text-primary flex-1 text-left text-xs font-semibold',
                  all ? 'text-primary' : 'text-muted-foreground'
                ]}
                draggable={onMove ? 'true' : undefined}
                aria-pressed={all}
                title={m.editor_route_focus_group()}
                onclick={(e) => pick(ids, e)}
              >
                {m.block_group_label()}
                <CountPill
                  count={ids.length}
                  title={m.block_group_child_count({ count: ids.length })}
                  class="bg-background ml-1"
                />
              </button>
              {#if onMove && !dragging}
                <GripVertical
                  aria-hidden="true"
                  class="text-muted-foreground size-4 shrink-0 opacity-0 transition-opacity group-hover/label:opacity-100"
                />
              {/if}
            </div>
            <ol class="flex flex-col gap-6" ondragover={holdOver} ondrop={drop}>
              {#each segment.stops as stop (stop.id)}
                {@render stopItem(stop)}
              {/each}
            </ol>
          </div>
          {@render plus(m.editor_route_insert_group(), () => onInsert(last.index, true))}
        </li>
      {:else}
        {@render stopItem(segment.stops[0])}
      {/if}
    {/each}
    {#if slot}
      <button
        type="button"
        tabindex="-1"
        aria-label={slot.label}
        title={slot.label}
        onclick={() => slot && onInsert(slot.index, slot.outside)}
        style:top="{slot.y - 10}px"
        style:left="{20 + LINE}px"
        class={[
          'bg-background border-primary text-primary absolute z-10 flex size-5 items-center justify-center rounded-full border transition-[top,opacity] duration-150 ease-out motion-reduce:transition-none',
          pointing ? 'opacity-100' : 'pointer-events-none opacity-0'
        ]}
      >
        <Plus class="size-3.5" />
      </button>
    {/if}
  </ol>
</nav>
