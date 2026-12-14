<script lang="ts">
  import TagChip from './TagChip.svelte';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import GripVertical from '@lucide/svelte/icons/grip-vertical';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Group from '@lucide/svelte/icons/group';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import IndentIncrease from '@lucide/svelte/icons/indent-increase';
  import IndentDecrease from '@lucide/svelte/icons/indent-decrease';
  import type { MoveDirection, RowMoves } from './dnd/types';
  import * as DropdownMenu from 'sailorcms/components/ui/dropdown-menu/index.js';
  import { Checkbox } from 'sailorcms/components/ui/checkbox/index.js';
  import IconAction from './editor/IconAction.svelte';
  import FoldToggle from './editor/FoldToggle.svelte';
  import StatusDot from './StatusDot.svelte';
  import { slide } from 'svelte/transition';
  import { quintIn, quintOut } from 'svelte/easing';
  import { m } from '$sailor/i18n';
  import { onMount } from 'svelte';
  import { provideShortcuts } from 'sailorcms/core/ui/shortcuts.svelte';
  import { plainTitle, stripHtml } from 'sailorcms/core/content/display';

  let {
    title,
    subtitle,
    open = $bindable(true),
    onToggle,
    onEdit,
    onGroup,
    onRemove,
    showRemove = true,
    dragAttributes = {},
    children,
    tags = [],
    badges = [],
    featured = false,
    showSelection = false,
    isSelected = false,
    onSelectNode,
    status,
    statusOptions,
    onStatusToggle,
    tree,
    move,
    canMove
  }: {
    title: string;
    subtitle?: string;
    /** Small neutral counters, e.g. how many items a relation field holds. */
    badges?: Array<{ label: string; count: number }>;
    open?: boolean;
    onToggle?: () => void;
    onEdit?: () => void;
    onGroup?: () => void;
    onRemove?: () => void;
    showRemove?: boolean;
    dragAttributes?: Record<string, any>;
    children?: any;
    tags?: Array<{ name: string } | string>;
    featured?: boolean;
    showSelection?: boolean;
    isSelected?: boolean;
    /** `range` when Shift was held, to tick every row from the last one clicked. */
    onSelectNode?: (checked: boolean, range?: boolean) => void;
    status?: string | null;
    statusOptions?: Array<{ label: string; value: string }>;
    onStatusToggle?: (next: string) => void;
    /**
     * Its place in a tree: checkbox and grip stay in a column at the left, and the
     * title steps in by `indent`, after a fold arrow when it has children, or an
     * empty slot as wide (`slot`) so it lines up with rows that have one.
     */
    tree?: { indent: number; slot?: boolean; folded: boolean; onFold?: () => void };
    /** Moving the row without dragging, from its menu or with Alt+arrow keys. */
    move?: RowMoves['move'];
    canMove?: RowMoves['canMove'];
  } = $props();

  const plainName = $derived(plainTitle(title));

  const moves = $derived(
    move && canMove
      ? (
          [
            ['up', ArrowUp, m.draggable_move_up()],
            ['down', ArrowDown, m.draggable_move_down()],
            ['in', IndentIncrease, m.draggable_indent()],
            ['out', IndentDecrease, m.draggable_outdent()]
          ] as const
        ).filter(([direction]) => canMove[direction])
      : []
  );

  // Rows that move with the keyboard list it among the shortcuts, once for the whole list
  onMount(() => {
    if (!move) return;
    const title = m.shortcuts_rows();
    const cleanups = [
      provideShortcuts('rows-move', () => ({
        title,
        shortcuts: [{ keys: ['Alt ↑', 'Alt ↓'], label: m.shortcuts_key_rows_move() }]
      })),
      ...(tree
        ? [
            provideShortcuts('rows-nest', () => ({
              title,
              shortcuts: [{ keys: ['Alt →', 'Alt ←'], label: m.shortcuts_key_rows_nest() }]
            }))
          ]
        : [])
    ];
    return () => cleanups.forEach((cleanup) => cleanup());
  });

  // Alt+Up/Down reorder, Alt+Right/Left nest under the row above or step out
  const KEYS: Record<string, MoveDirection> = {
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowRight: 'in',
    ArrowLeft: 'out'
  };
  function handleKeys(e: KeyboardEvent) {
    const direction = KEYS[e.key];
    if (!e.altKey || e.shiftKey || e.ctrlKey || e.metaKey || !direction) return;
    if (!move || !canMove?.[direction]) return;
    e.preventDefault();
    e.stopPropagation();
    move(direction);
  }

  // Callers pass a description straight through, and a description can be a
  // rich text field. Both the preview and its tooltip render as text, so any
  // markup would show up literally.
  // A description that opens with the title says it twice, so only the rest shows.
  // Whether Shift was held as the checkbox was pressed
  let shift = false;

  const subtitleText = $derived.by(() => {
    const text = subtitle ? stripHtml(subtitle).trim() : '';
    if (!text.toLowerCase().startsWith(title.toLowerCase())) return text;
    return text.slice(title.length).replace(/^[\s\-–—:,.]+/, '');
  });

  // Row click expands/collapses only when there is something to expand AND
  // when the card isn't using a modal-edit pattern (onEdit takes over from
  // the chevron and inline expansion in that mode).
  let rowToggleEnabled = $derived(!!children && !onEdit);
  /** What a click on the row or its title does: open the item, or fold its fields. */
  const rowAction = $derived(onEdit ?? (rowToggleEnabled ? handleToggle : undefined));

  function handleToggle() {
    open = !open;
    onToggle?.();
  }

  function handleHeaderClick() {
    rowAction?.();
  }

  function handleStatusClick() {
    if (!onStatusToggle || !statusOptions || statusOptions.length < 2 || !status) return;
    const idx = statusOptions.findIndex((o) => o.value === status);
    const next = statusOptions[(idx + 1) % statusOptions.length].value;
    onStatusToggle(next);
  }
</script>

<!-- A row in a sortable list: the grip and title first, quiet actions last, and the
     fields below when open. Rows share one card with a line between them (the list
     draws it); a selected row is tinted -->
<div class={['flex flex-col', isSelected && 'bg-primary/5']} role="listitem">
  <!-- The title is the toggle; a click anywhere on the row does the same, for the mouse -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class={[
      // Tree rows are denser: many short titles, nothing to open in place
      'group/row hover:bg-muted/40 flex min-w-0 items-center gap-2 pr-2 pl-4',
      tree ? 'min-h-9 py-0.5' : 'min-h-11.5 py-1',
      rowAction && 'cursor-pointer'
    ]}
    onclick={handleHeaderClick}
    onkeydown={handleKeys}
  >
    {#if showSelection}
      <!-- Bound both ways, so it always shows the list's selection, which a group's
           heading or a Shift range can change for more than this row -->
      <Checkbox
        bind:checked={
          () => isSelected,
          (checked) => {
            onSelectNode?.(checked, shift);
            shift = false;
          }
        }
        onpointerdown={(e: PointerEvent) => (shift = e.shiftKey)}
        onclick={(e) => e.stopPropagation()}
        aria-label={m.draggable_select_row()}
      />
    {/if}
    <button
      type="button"
      class="text-muted-foreground/60 hover:bg-muted hover:text-foreground flex h-7 w-4 shrink-0 cursor-grab items-center justify-center rounded-md active:cursor-grabbing"
      data-drag-handle
      tabindex="-1"
      aria-label={m.table_drag_to_reorder()}
      onclick={(e) => e.stopPropagation()}
      {...dragAttributes}
    >
      <GripVertical class="size-4" />
    </button>
    {#if tree && (tree.indent || tree.onFold || tree.slot)}
      <!-- Pulled in by half the row's gap on each side: 4px from the grip, 4px to the title -->
      <span class="-mx-1 flex shrink-0 items-center" style="padding-left: {tree.indent}px">
        {#if tree.onFold}
          <button
            type="button"
            class="text-muted-foreground hover:bg-muted hover:text-foreground flex h-5 w-4 items-center justify-center rounded"
            aria-expanded={!tree.folded}
            aria-label={tree.folded
              ? m.draggable_unfold({ name: title })
              : m.draggable_fold({ name: title })}
            onclick={(e) => {
              e.stopPropagation();
              tree.onFold?.();
            }}
          >
            <ChevronRight class={['size-4 transition-transform', !tree.folded && 'rotate-90']} />
          </button>
        {:else if tree.slot}
          <span class="h-5 w-4"></span>
        {/if}
      </span>
    {/if}
    <!-- Medium, like titles in the lists' tables; a group's heading row stands out -->
    <h4 class={['min-w-0 truncate text-sm', tree?.onFold ? 'font-semibold' : 'font-medium']}>
      {#if rowAction}
        <button
          type="button"
          class="hover:text-primary text-left"
          aria-expanded={onEdit ? undefined : open}
          onclick={(e) => {
            e.stopPropagation();
            rowAction?.();
          }}
        >
          {plainName}
        </button>
      {:else}
        {plainName}
      {/if}
    </h4>
    {#if subtitleText}
      <span class="text-muted-foreground/80 min-w-0 truncate text-xs" title={subtitleText}>
        {subtitleText}
      </span>
    {/if}
    {#each tags.slice(0, 3) as tag (typeof tag === 'string' ? tag : tag.name)}
      <TagChip>{typeof tag === 'string' ? tag : tag.name}</TagChip>
    {/each}
    {#if tags.length > 3}
      <span class="text-muted-foreground shrink-0 text-xs">
        {m.draggable_more_count({ count: tags.length - 3 })}
      </span>
    {/if}
    {#if featured}
      <TagChip>{m.draggable_featured()}</TagChip>
    {/if}

    <div
      class="ml-auto flex shrink-0 items-center"
      role="presentation"
      onclick={(e) => e.stopPropagation()}
    >
      <!-- Counts as a right-aligned column, so they line up down the list -->
      {#each badges as badge (badge.label)}
        <span
          class={[
            'w-16 text-right text-sm tabular-nums',
            badge.count ? 'text-muted-foreground' : 'text-muted-foreground/40'
          ]}
          title="{badge.label}: {badge.count}"
        >
          {badge.count || '–'}
        </span>
      {/each}
      {#if status && onStatusToggle}
        <button
          type="button"
          onclick={handleStatusClick}
          class="hover:bg-muted text-hint mr-1 rounded-md px-2 py-1"
          title={m.draggable_status_toggle()}
        >
          <StatusDot {status} />
        </button>
      {/if}
      <!-- One quiet menu for the row's actions; the row itself opens the item -->
      {#if onEdit || onGroup || showRemove || moves.length}
        <DropdownMenu.Root>
          <DropdownMenu.Trigger>
            {#snippet child({ props })}
              <IconAction {...props} icon={Ellipsis} label={m.table_actions()} />
            {/snippet}
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="end" class="w-44">
            {#if onEdit}
              <DropdownMenu.Item onSelect={onEdit}>
                <Pencil />{m.table_action_edit()}
              </DropdownMenu.Item>
            {/if}
            {#each moves as [direction, Icon, label] (direction)}
              <DropdownMenu.Item onSelect={() => move?.(direction)}>
                <Icon />{label}
              </DropdownMenu.Item>
            {/each}
            {#if moves.length && (onGroup || showRemove)}<DropdownMenu.Separator />{/if}
            {#if onGroup}
              <DropdownMenu.Item onSelect={onGroup}>
                <Group />{m.block_group_wrap_block()}
              </DropdownMenu.Item>
            {/if}
            {#if showRemove}
              <DropdownMenu.Item variant="destructive" onSelect={() => onRemove?.()}>
                <Trash2 />{m.common_delete()}
              </DropdownMenu.Item>
            {/if}
          </DropdownMenu.Content>
        </DropdownMenu.Root>
      {/if}
      {#if children && !onEdit}
        <FoldToggle {open} onclick={handleToggle} name={plainName} />
      {/if}
    </div>
  </div>

  {#if children && open}
    <div
      class="flex flex-col gap-4 border-t px-4 pt-4 pb-4"
      in:slide={{ duration: 300, easing: quintOut }}
      out:slide={{ duration: 200, easing: quintIn }}
    >
      {@render children()}
    </div>
  {/if}
</div>
