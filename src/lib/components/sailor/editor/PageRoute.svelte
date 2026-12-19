<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus';
  import GripVertical from '@lucide/svelte/icons/grip-vertical';
  import GroupIcon from '@lucide/svelte/icons/group';
  import { m } from '$sailor/i18n';
  import { keyLabel } from 'sailorcms/core/ui/keys';
  import type { BlockFocus } from './block-focus.svelte';
  import { DETAILS_ID, type RouteStop } from './blocks';
  import DropMarker from '../dnd/DropMarker.svelte';
  import { touchHandle } from '../dnd/touch-drag';

  /**
   * The page's blocks as an outline: one row per stop with its number, icon and content.
   * Clicking a stop, or a group's label, narrows the editor to just that, and clicking it
   * again shows every block; Ctrl or Cmd adds to what shows, Shift adds a range. A line
   * follows the pointer to the nearest gap between rows, with a + at its end to add a
   * block there; its indent says whether it goes in a group or after it. With `onMove`,
   * rows drag (the number turns into a grip on hover) onto a block's upper or lower half,
   * a group's label (first in the group), or the space under a group. A group drags by
   * its label, with its blocks, to before or after another stop or group outside it.
   */
  let {
    stops,
    emptyGroups = [],
    focus,
    active = null,
    unseen,
    onOpen,
    onInsert,
    onInsertInto,
    onMove
  }: {
    stops: RouteStop[];
    /** Groups with no blocks yet, each after the stop it follows (null: first). */
    emptyGroups?: { id: string; after: string | null }[];
    focus: BlockFocus;
    active?: string | null;
    /** Stops the side the editor is viewing as won't see, left out (the rest keep their numbers). */
    unseen?: Set<string>;
    onOpen: (id: string) => void;
    /** Add a block after the stop at this index; `outside` puts it after the stop's group. */
    onInsert: (index: number, outside?: boolean) => void;
    /** Add a block into an empty group. */
    onInsertInto?: (group: string) => void;
    /** Move a block or group before or after a stop or group, or a block first into a group. */
    onMove?: (id: string, target: string, where: 'before' | 'after' | 'into') => void;
  } = $props();

  const add = keyLabel('Ctrl');

  type Numbered = RouteStop & { index: number };

  const order = $derived(stops.map((s) => s.id));

  function pick(ids: string[], e: MouseEvent) {
    focus.pick(ids, order, { add: e.ctrlKey || e.metaKey, range: e.shiftKey });
    if (ids.length === 1 && focus.has(ids[0])) onOpen(ids[0]);
  }

  // One line follows the pointer to the gap nearest it, the + at its end.
  // The per-gap buttons below stay for the keyboard.
  let routeEl: HTMLOListElement | undefined = $state();
  let slot = $state<{
    index: number;
    outside: boolean;
    y: number;
    left: number;
    label: string;
  } | null>(null);

  // Dragging a block along the route
  type Where = 'before' | 'after' | 'into';
  let dragging = $state<string | null>(null);
  let over = $state<{ id: string; where: Where } | null>(null);

  const groupIds = $derived(
    new Set([...stops.flatMap((s) => (s.group ? [s.group] : [])), ...emptyGroups.map((g) => g.id)])
  );
  const draggingGroup = $derived(!!dragging && groupIds.has(dragging));

  function startDrag(e: DragEvent, id: string) {
    if (!onMove || !e.dataTransfer) return;
    e.stopPropagation();
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
    dragging = id;
    slot = null;
  }

  function endDrag() {
    dragging = null;
    over = null;
  }

  /** Over a target: `into` as given, else the half of it the pointer is in. */
  function dragOver(e: DragEvent, id: string, into = false) {
    if (!aim(id, e.currentTarget as HTMLElement, e.clientY, into)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
  }

  /** Where a drop on `id` (its element `el`) would land, the pointer at `y`; false if nowhere. */
  function aim(id: string, el: HTMLElement, y: number, into = false) {
    if (!dragging || dragging === id) return false;
    if (draggingGroup) {
      // Groups don't nest: over a block in a group, the target is that whole group
      const inGroup = stops.find((s) => s.id === id)?.group;
      if (inGroup === dragging) return false;
      if (inGroup) id = inGroup;
      // Halves of the whole group, wherever in it the pointer is
      if (groupIds.has(id)) el = el.closest<HTMLElement>('[data-group]') ?? el;
      into = false;
    }
    const box = el.getBoundingClientRect();
    const where: Where = into
      ? 'into'
      : id === DETAILS_ID || y > box.top + box.height / 2
        ? 'after'
        : 'before';
    if (over?.id !== id || over.where !== where) over = { id, where };
    return true;
  }

  // Touch: phones don't start the browser's drag, so the grip drags by pointer instead;
  // the target is whatever row is under the finger
  function touchFor(id: string) {
    return touchHandle({
      start() {
        if (!onMove) return;
        dragging = id;
        slot = null;
      },
      over(hit, _x, y) {
        if (!dragging || !hit || !routeEl?.contains(hit)) return;
        const label = hit.closest<HTMLElement>('[data-group-label]');
        const row = hit.closest<HTMLElement>('[data-stop]');
        const group = hit.closest<HTMLElement>('[data-group]');
        if (label) aim(label.dataset.groupLabel!, label, y, true);
        else if (row) aim(row.dataset.stop!, row, y);
        else if (group) aim(group.dataset.group!, group, y);
      },
      drop() {
        if (dragging && over) onMove?.(dragging, over.id, over.where);
        endDrag();
      },
      cancel: endDrag
    });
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

  // Every gap is the bottom edge of a stop, or of a group for "after the group", and
  // starts where that row does, so the line's indent shows which it is
  function trackSlot(e: PointerEvent) {
    if (!routeEl || dragging) return;
    const box = routeEl.getBoundingClientRect();
    const y = e.clientY - box.top;
    let best: typeof slot = null;
    for (const el of routeEl.querySelectorAll<HTMLElement>('[data-slot]')) {
      const r = el.getBoundingClientRect();
      const at = r.bottom - box.top;
      if (best && Math.abs(best.y - y) <= Math.abs(at - y)) continue;
      best = {
        index: Number(el.dataset.slot),
        outside: el.dataset.outside !== undefined,
        y: at,
        left: r.left - box.left,
        label: el.dataset.label ?? ''
      };
    }
    slot = best;
  }

  // Consecutive stops in the same group become one segment; an empty group is its own
  const segments = $derived.by(() => {
    const out: { group: string | null; stops: Numbered[] }[] = [];
    const emptyAfter = (id: string | null) =>
      emptyGroups.filter((g) => g.after === id).map((g) => ({ group: g.id, stops: [] }));
    out.push(...emptyAfter(null));
    stops.forEach((stop, index) => {
      const last = out.at(-1);
      if (unseen?.has(stop.id)) {
        // Left out; numbers count every stop, so the gap shows
      } else if (stop.group && last?.group === stop.group) last.stops.push({ ...stop, index });
      else out.push({ group: stop.group, stops: [{ ...stop, index }] });
      // An empty group after a grouped stop follows that stop's whole group
      const next = stops[index + 1];
      if (!stop.group || next?.group !== stop.group) out.push(...emptyAfter(stop.id));
    });
    return out;
  });
</script>

{#snippet plus(label: string, onclick: () => void)}
  <!-- For the keyboard: at the end of the gap below what it adds after -->
  <button
    type="button"
    {onclick}
    aria-label={label}
    title={label}
    class="bg-background border-primary text-primary-ink pointer-events-none absolute right-0 bottom-0 z-10 flex size-5 translate-y-1/2 items-center justify-center rounded-full border opacity-0 focus-visible:pointer-events-auto focus-visible:opacity-100"
  >
    <Plus class="size-3.5" />
  </button>
{/snippet}

<!-- Touch screens only: the grip that drags a row or group by pointer, always in view -->
{#snippet touchGrip(id: string)}
  <span
    aria-hidden="true"
    class="text-muted-foreground hidden size-8 shrink-0 touch-none items-center justify-center pointer-coarse:flex"
    {...touchFor(id)}
  >
    <GripVertical class="size-4" />
  </span>
{/snippet}

{#snippet stopItem(stop: Numbered)}
  {const on = $derived(focus.has(stop.id))}
  {const current = $derived(!focus.active && active === stop.id)}
  {const dim = $derived(focus.active && !on)}
  {const movable = $derived(!!onMove && stop.id !== DETAILS_ID)}
  {const Icon = $derived(stop.icon)}
  <li
    class={[
      'group/stop relative flex items-center',
      movable && 'cursor-grab active:cursor-grabbing',
      dragging === stop.id && 'opacity-40'
    ]}
    data-stop={stop.id}
    data-slot={stop.index}
    data-label={m.editor_route_insert({ name: stop.summary || stop.name })}
    draggable={movable ? 'true' : undefined}
    ondragstart={movable ? (e) => startDrag(e, stop.id) : undefined}
    ondragend={endDrag}
    ondragover={(e) => dragOver(e, stop.id)}
    ondrop={drop}
  >
    {#if over?.id === stop.id}
      <DropMarker class={over.where === 'before' ? 'top-0' : 'bottom-0'} />
    {/if}
    <button
      type="button"
      onclick={(e) => pick([stop.id], e)}
      draggable={movable ? 'true' : undefined}
      aria-pressed={on}
      aria-current={current ? 'step' : undefined}
      title="{stop.name}. {m.editor_route_focus_toggle({ add })}"
      class={[
        'hover:bg-muted/60 flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left',
        current && 'bg-muted hover:bg-muted'
      ]}
    >
      <!-- With a mouse the number turns into the grip on hover; on touch screens the grip
           sits at the row's end all the time. The whole row drags -->
      <span class="relative flex w-5 shrink-0 justify-start" aria-hidden="true">
        <span
          class={[
            'text-xs tabular-nums',
            movable && !dragging && 'pointer-fine:group-hover/stop:opacity-0',
            current || on ? 'text-primary-ink' : 'text-muted-foreground'
          ]}
        >
          {stop.index + 1}
        </span>
        {#if movable && !dragging}
          <GripVertical
            class="text-muted-foreground absolute top-1/2 -left-1 size-4 -translate-y-1/2 opacity-0 pointer-fine:group-hover/stop:opacity-100"
          />
        {/if}
      </span>
      {#if Icon}
        <Icon
          aria-hidden="true"
          class={['size-4 shrink-0', current ? 'text-primary-ink' : 'text-muted-foreground']}
        />
      {/if}
      <!-- Outside the focus, the name goes muted: still readable, as it's still a click -->
      <span
        class={[
          'min-w-0 flex-1 truncate text-sm',
          current && 'text-primary-ink',
          dim && 'text-muted-foreground'
        ]}
      >
        {stop.summary || stop.name}
      </span>
    </button>
    {#if movable}
      {@render touchGrip(stop.id)}
    {/if}
    {@render plus(m.editor_route_insert({ name: stop.summary || stop.name }), () =>
      onInsert(stop.index)
    )}
  </li>
{/snippet}

<nav aria-label={m.editor_route_title()}>
  <ol
    bind:this={routeEl}
    class="relative flex flex-col"
    onpointermove={trackSlot}
    onpointerleave={() => (slot = null)}
    ondragover={holdOver}
    ondrop={drop}
    ondragleave={(e) => {
      if (!routeEl?.contains(e.relatedTarget as Node | null)) over = null;
    }}
  >
    {#each segments as segment (segment.group ?? segment.stops[0].id)}
      {#if segment.group}
        {const ids = $derived(segment.stops.map((s) => s.id))}
        {const all = $derived(ids.length > 0 && ids.every((id) => focus.has(id)))}
        {const last = $derived(segment.stops.at(-1))}
        <!-- A group ends with a short gap of its own, the place for "after the group" -->
        <li
          class={['relative pb-2', dragging === segment.group && 'opacity-40']}
          data-group={segment.group}
          data-slot={last?.index}
          data-outside=""
          data-label={m.editor_route_insert_group()}
          ondragover={(e) => dragOver(e, segment.group!)}
          ondrop={drop}
        >
          {#if over?.id === segment.group && over.where !== 'into'}
            <DropMarker class={over.where === 'before' ? 'top-0' : 'bottom-0'} />
          {/if}
          <!-- The label is the group's handle -->
          <div
            class={[
              'group/label relative flex h-8 items-center gap-2 pl-2',
              onMove && 'cursor-grab active:cursor-grabbing'
            ]}
            role="presentation"
            data-group-label={segment.group}
            draggable={onMove ? 'true' : undefined}
            ondragstart={(e) => startDrag(e, segment.group!)}
            ondragend={endDrag}
            ondragover={(e) => dragOver(e, segment.group!, true)}
            ondrop={drop}
          >
            {#if over?.id === segment.group && over.where === 'into'}
              <DropMarker inside />
            {/if}
            <span class="relative flex w-5 shrink-0 justify-start" aria-hidden="true">
              {#if onMove && !dragging}
                <GripVertical
                  class="text-muted-foreground -ml-1 size-4 opacity-0 pointer-fine:group-hover/label:opacity-100"
                />
              {/if}
            </span>
            <button
              type="button"
              class={[
                'hover:text-primary-ink flex min-w-0 flex-1 items-center gap-2 text-left text-xs font-semibold',
                all ? 'text-primary-ink' : 'text-muted-foreground'
              ]}
              draggable={onMove ? 'true' : undefined}
              aria-pressed={all}
              title={m.editor_route_focus_group()}
              onclick={(e) => ids.length && pick(ids, e)}
            >
              <GroupIcon class="size-4 shrink-0" aria-hidden="true" />
              {m.block_group_label()}
            </button>
            {#if onMove}
              {@render touchGrip(segment.group!)}
            {/if}
          </div>
          <ol
            class="border-border ml-[22px] flex flex-col border-l pl-1"
            ondragover={holdOver}
            ondrop={drop}
          >
            {#each segment.stops as stop (stop.id)}
              {@render stopItem(stop)}
            {:else}
              {#if onInsertInto}
                <li>
                  <button
                    type="button"
                    onclick={() => onInsertInto(segment.group!)}
                    class="text-muted-foreground hover:text-primary-ink hover:bg-muted/60 flex h-8 w-full items-center gap-2 rounded-lg px-2 text-sm"
                  >
                    <span class="flex w-5 shrink-0 justify-start">
                      <Plus class="size-4" aria-hidden="true" />
                    </span>
                    {m.editor_blocks_add_button()}
                  </button>
                </li>
              {/if}
            {/each}
          </ol>
          {#if last}
            {@render plus(m.editor_route_insert_group(), () => onInsert(last.index, true))}
          {/if}
        </li>
      {:else}
        {@render stopItem(segment.stops[0])}
      {/if}
    {/each}
    {#if slot}
      <span
        aria-hidden="true"
        class="bg-primary pointer-events-none absolute right-2.5 z-10 h-0.5 rounded-full transition-[top,left] duration-150 ease-out motion-reduce:transition-none"
        style:top="{slot.y - 1}px"
        style:left="{slot.left + 8}px"
      ></span>
      <button
        type="button"
        tabindex="-1"
        aria-label={slot.label}
        title={slot.label}
        onclick={() => slot && onInsert(slot.index, slot.outside)}
        style:top="{slot.y - 10}px"
        class="bg-background border-primary text-primary-ink absolute right-0 z-10 flex size-5 items-center justify-center rounded-full border transition-[top] duration-150 ease-out motion-reduce:transition-none"
      >
        <Plus class="size-3.5" />
      </button>
    {/if}
  </ol>
</nav>
