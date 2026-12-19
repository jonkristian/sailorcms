<script lang="ts">
  import { isCompact } from '../editor/editor-layout.svelte';
  import EmptyState from '../EmptyState.svelte';
  import Card from '../Card.svelte';
  import { Checkbox } from 'sailorcms/components/ui/checkbox/index.js';
  import { FoldState, parentIds } from '../fold-state.svelte';
  import GripVertical from '@lucide/svelte/icons/grip-vertical';
  import ChevronUp from '@lucide/svelte/icons/chevron-up';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow
  } from 'sailorcms/components/ui/table/index.js';
  import type { Snippet } from 'svelte';
  import { m } from '$sailor/i18n';
  import DropMarker from '../dnd/DropMarker.svelte';
  import { touchHandle } from '../dnd/touch-drag';

  interface Column {
    key: string;
    label: string;
    sortable?: boolean;
    hidden?: boolean;
    width?: number | string;
    align?: 'right';
  }

  export interface Props {
    items: any[];
    columns: Column[];
    sortable?: boolean;
    selectable?: boolean;
    selectedItems?: string[];
    /** A row's checkbox; `range` when Shift was held. */
    onSelect?: (id: string, selected: boolean, range?: boolean) => void;
    onSelectAll?: (selected: boolean) => void;
    onReorder?: (newItems: any[]) => void;
    isDeleteDisabled?: (item: any) => boolean; // Function to check if delete should be disabled for this item
    empty?: Snippet; // Snippet for empty state
    // Column sorting props
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
    onColumnSort?: (columnKey: string) => void;
    // Custom cell rendering
    cellRenderer?: Snippet<[any, Column]>; // Snippet for custom cell rendering: (item: any, column: Column) => any
    // Hierarchical props
    nestable?: boolean; // Enable hierarchical display
    onNestChange?: (draggedId: string, newParentId: string | null, newIndex: number) => void;
    // Optional row click — when set, the whole row becomes clickable. Bubble
    // handling: native form controls (`button`, `a`, `input`) and elements
    // marked `data-row-click="ignore"` stop the click from triggering the row
    // handler. That lets cell renderers keep interactive children without
    // double-firing.
    onRowClick?: (item: any) => void;
    /** Actions for a row, shown at its end on hover or focus. */
    rowActions?: Snippet<[any]>;
    /** Below the rows, inside the table's card, e.g. its pagination. */
    footer?: Snippet;
    /** Tighter rows; follows Compact unless set. */
    dense?: boolean;
    /** Which parents are open, when the page keeps it (to remember it, or open all). */
    fold?: FoldState;
  }

  let {
    items,
    columns,
    sortable = false,
    selectable = false,
    selectedItems = [],
    onSelect,
    onSelectAll,
    onReorder,
    isDeleteDisabled,
    empty,
    sortBy,
    sortOrder,
    onColumnSort,
    cellRenderer,
    nestable = false,
    onNestChange,
    onRowClick,
    rowActions,
    footer,
    dense,
    fold: foldProp
  }: Props = $props();

  const cellY = $derived((dense ?? isCompact()) ? 'py-2' : 'py-3');
  // The first column's left padding, unless the checkbox column comes first
  const firstPad = $derived(selectable ? '' : 'pl-4');

  // Skip row click when the user actually clicked a child button/link/input or
  // an element explicitly marked `data-row-click="ignore"`. Keeps row-as-button
  // ergonomic without breaking nested controls (e.g. a "Retry" button cell).
  function shouldIgnoreRowClick(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    return Boolean(
      target.closest(
        'button, a, input, textarea, select, label, [role="button"], [data-row-click="ignore"]'
      )
    );
  }

  // Drag and drop state
  let draggedIndex: number = $state(-1);
  let dragOverIndex: number = $state(-1);
  let isDragging = $state(false);
  let dropPosition: 'before' | 'after' | 'inside' = $state('after');

  // Which parents are open: the page's, else the table's own, all shut
  const ownFold = new FoldState({ startOpen: false, ids: () => parentIds(items ?? []) });
  const fold = $derived(foldProp ?? ownFold);

  // Interface for hierarchical items
  interface HierarchicalItem {
    item: any;
    level: number;
    hasChildren: boolean;
    isExpanded: boolean;
    parentId: string | null;
    originalIndex?: number;
  }

  // Build hierarchical structure when nestable is enabled
  const hierarchicalItems: HierarchicalItem[] = $derived.by(() => {
    if (!items || !Array.isArray(items)) {
      return [];
    }

    if (!nestable) {
      return items.map((item, index) => ({
        item,
        level: 0,
        hasChildren: false,
        isExpanded: false,
        parentId: null,
        originalIndex: index
      }));
    }

    // Build parent-child map. Treat self-cycles and dangling parent_ids as
    // roots so corrupted rows remain visible (otherwise they'd vanish entirely).
    const itemIds = new Set(items.map((i) => i.id));
    const childrenMap = new Map<string, any[]>();
    const rootItems: any[] = [];

    items.forEach((item) => {
      const parentId = item.parent_id;
      const hasValidParent = parentId && parentId !== item.id && itemIds.has(parentId);
      if (hasValidParent) {
        if (!childrenMap.has(parentId)) {
          childrenMap.set(parentId, []);
        }
        childrenMap.get(parentId)!.push(item);
      } else {
        rootItems.push(item);
      }
    });

    // Recursively build flat hierarchical structure
    const result: HierarchicalItem[] = [];

    function addItemsToResult(itemsToAdd: any[], level: number = 0) {
      // Sort items by their sort order before processing
      const sortedItems = [...itemsToAdd].sort((a, b) => (a.sort || 0) - (b.sort || 0));

      sortedItems.forEach((item) => {
        const children = childrenMap.get(item.id) || [];
        const hasChildren = children.length > 0;
        const isExpanded = hasChildren && fold.isOpen(item.id);

        result.push({
          item,
          level,
          hasChildren,
          isExpanded,
          parentId: item.parent_id || null,
          originalIndex: items.indexOf(item)
        });

        // Add children if expanded (children will be sorted recursively)
        if (hasChildren && isExpanded) {
          addItemsToResult(children, level + 1);
        }
      });
    }

    // Sort root items by sort order before processing
    const sortedRootItems = [...rootItems].sort((a, b) => (a.sort || 0) - (b.sort || 0));
    addItemsToResult(sortedRootItems);
    return result;
  });

  // Selection helpers
  const visibleItems = $derived(hierarchicalItems.map((h) => h.item));
  const isAllSelected = $derived(
    visibleItems.length > 0 && selectedItems.length === visibleItems.length
  );
  const isSomeSelected = $derived(
    selectedItems.length > 0 && selectedItems.length < visibleItems.length
  );

  // Drag handlers
  function handleDragStart(event: DragEvent, index: number) {
    if (!event.dataTransfer || !sortable) return;

    draggedIndex = index;
    isDragging = true;

    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', index.toString());

    const target = event.target as HTMLElement;
    target.style.opacity = '0.5';
  }

  function handleDragEnd(event?: DragEvent) {
    draggedIndex = -1;
    dragOverIndex = -1;
    isDragging = false;

    const target = event?.target as HTMLElement | undefined;
    if (target) target.style.opacity = '';
  }

  /** What the drag handlers read of an event; touch drags pass their own. */
  type DragLike = Pick<DragEvent, 'preventDefault' | 'currentTarget' | 'clientY'> & {
    dataTransfer?: DataTransfer | null;
  };

  let bodyEl: HTMLElement | null = $state(null);

  /** Dragging row `index` by touch drives the same handlers as a mouse. */
  function touchFor(index: number) {
    return touchHandle({
      start() {
        draggedIndex = index;
        isDragging = true;
      },
      over(el, _x, y) {
        const target = el?.closest<HTMLElement>('[data-drop-index]');
        if (!target || !bodyEl?.contains(target)) return;
        handleDragOver(
          { preventDefault() {}, currentTarget: target, clientY: y },
          Number(target.dataset.dropIndex)
        );
      },
      drop() {
        if (dragOverIndex !== -1) {
          handleDrop({ preventDefault() {}, currentTarget: null, clientY: 0 }, dragOverIndex);
        }
        handleDragEnd();
      },
      cancel: () => handleDragEnd()
    });
  }

  function handleDragOver(event: DragLike, index: number) {
    if (!sortable) return;

    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';

    if (draggedIndex !== -1 && draggedIndex !== index) {
      dragOverIndex = index;

      const target = event.currentTarget as HTMLElement;
      const rect = target.getBoundingClientRect();
      const mouseY = event.clientY - rect.top;
      const height = rect.height;

      if (nestable) {
        const hierarchicalArray = hierarchicalItems;
        const targetHierarchicalItem = hierarchicalArray[index];
        const draggedHierarchicalItem = hierarchicalArray[draggedIndex];

        // Prevent dropping an item into itself (but allow dropping into other items)
        const wouldCreateCycle =
          draggedHierarchicalItem &&
          targetHierarchicalItem.item.id === draggedHierarchicalItem.item.id;

        // Determine drop position based on mouse position and nesting capability.
        // Keep the "inside" band narrow (middle 20%) so casual drops between rows
        // don't accidentally nest the dragged item under an adjacent row.
        if (mouseY < height * 0.4) {
          dropPosition = 'before';
        } else if (mouseY < height * 0.6 && !wouldCreateCycle) {
          dropPosition = 'inside';
        } else {
          dropPosition = 'after';
        }
      } else {
        dropPosition = mouseY < height * 0.5 ? 'before' : 'after';
      }
    }
  }

  function handleDragLeave(event: DragEvent) {
    if (!sortable) return;

    const relatedTarget = event.relatedTarget as HTMLElement;
    const currentTarget = event.currentTarget as HTMLElement;

    if (!currentTarget.contains(relatedTarget)) {
      dragOverIndex = -1;
    }
  }

  function handleDrop(event: DragLike, dropIndex: number) {
    if (!sortable) return;

    event.preventDefault();

    if (draggedIndex === -1) return;

    // Bail when dropping on self, or when the drop fires without a visible
    // indicator (stale dropPosition from a prior hover). Without this, an
    // 'inside' drop on the dragged row sets parent_id = id, orphaning it.
    if (draggedIndex === dropIndex || dragOverIndex !== dropIndex) {
      dragOverIndex = -1;
      return;
    }

    const hierarchicalArray = hierarchicalItems;

    if (nestable && onNestChange) {
      let newParentId: string | null = null;
      let newIndex = dropIndex;

      const draggedHierarchicalItem = hierarchicalArray[draggedIndex];
      const targetHierarchicalItem = hierarchicalArray[dropIndex];

      // Check if both items are top-level (simple reorder case)
      const draggedIsTopLevel = !draggedHierarchicalItem.item.parent_id;
      const targetIsTopLevel = !targetHierarchicalItem.item.parent_id;
      const isSimpleTopLevelReorder =
        draggedIsTopLevel && targetIsTopLevel && dropPosition !== 'inside';

      // Handle simple top-level reordering with onReorder instead of onNestChange
      if (isSimpleTopLevelReorder && onReorder) {
        const newItems = [...items];
        // `draggedIndex` and `dropIndex` count *visible* rows. `items` is the
        // flat set, which is a different sequence the moment anything is nested
        // or collapsed — so the indices have to be resolved back through ids.
        const fromIndex = newItems.findIndex((i) => i.id === draggedHierarchicalItem.item.id);
        const toIndex = newItems.findIndex((i) => i.id === targetHierarchicalItem.item.id);
        if (fromIndex === -1 || toIndex === -1) {
          dragOverIndex = -1;
          return;
        }

        const [draggedItem] = newItems.splice(fromIndex, 1);
        let insertIndex = dropPosition === 'after' ? toIndex + 1 : toIndex;
        // Adjust for removal if dragged index was before insert position
        if (fromIndex < insertIndex) {
          insertIndex--;
        }

        newItems.splice(insertIndex, 0, draggedItem);
        onReorder(newItems);
        return;
      }

      // Calculate new parent and sibling index using a more robust approach
      if (dropPosition === 'inside') {
        newParentId = targetHierarchicalItem.item.id;
        newIndex = 0; // First child
        // Auto-expand the target so the moved child stays visible after re-render —
        // otherwise it appears to vanish even though it's correctly nested.
        fold.open(targetHierarchicalItem.item.id);
      } else {
        // For 'before' and 'after', use target's parent
        newParentId = targetHierarchicalItem.item.parent_id;

        // Get all actual siblings with the same parent_id from original items
        const siblings = items
          .filter(
            (item) => item.parent_id === newParentId && item.id !== draggedHierarchicalItem.item.id // Exclude dragged item
          )
          .sort((a, b) => (a.sort || 0) - (b.sort || 0));

        // Find target item's position among siblings
        const targetPosition = siblings.findIndex((s) => s.id === targetHierarchicalItem.item.id);

        if (dropPosition === 'before') {
          newIndex = Math.max(0, targetPosition);
        } else {
          // 'after'
          newIndex = targetPosition + 1;
        }
      }

      onNestChange(draggedHierarchicalItem.item.id, newParentId, newIndex);
    } else {
      // Fallback to simple reordering for non-nestable tables
      const hierarchicalArray = hierarchicalItems;
      if (draggedIndex >= hierarchicalArray.length || dropIndex >= hierarchicalArray.length) {
        return;
      }

      const draggedHierarchicalItem = hierarchicalArray[draggedIndex];
      const targetHierarchicalItem = hierarchicalArray[dropIndex];

      if (!draggedHierarchicalItem || !targetHierarchicalItem) {
        return;
      }

      // Find the actual indices in the original items array
      const draggedItemIndex = items.findIndex(
        (item) => item.id === draggedHierarchicalItem.item.id
      );
      const targetItemIndex = items.findIndex((item) => item.id === targetHierarchicalItem.item.id);

      if (draggedItemIndex === -1 || targetItemIndex === -1) {
        return;
      }

      const newItems = [...items];
      const [draggedItem] = newItems.splice(draggedItemIndex, 1);

      let insertIndex = targetItemIndex;
      if (dropPosition === 'after') {
        // Adjust target index after removal if needed
        insertIndex = draggedItemIndex < targetItemIndex ? targetItemIndex : targetItemIndex + 1;
      } else {
        // 'before'
        insertIndex = draggedItemIndex < targetItemIndex ? targetItemIndex - 1 : targetItemIndex;
      }

      // Ensure valid index bounds
      insertIndex = Math.max(0, Math.min(insertIndex, newItems.length));

      newItems.splice(insertIndex, 0, draggedItem);
      onReorder?.(newItems);
    }

    dragOverIndex = -1;
  }

  // Selection handlers
  function handleSelectAll(checked: boolean) {
    onSelectAll?.(checked);
  }

  // Whether Shift was held as a row's checkbox was pressed
  let shift = false;

  function getDropIndicatorPosition(targetIndex: number): number {
    if (typeof document === 'undefined') return 0;

    try {
      const tableBody = document.querySelector('tbody');
      if (!tableBody) return 0;

      const rows = tableBody.querySelectorAll('tr');
      if (!rows[targetIndex]) return 0;

      const targetRow = rows[targetIndex];
      const rect = targetRow.getBoundingClientRect();
      const tableContainer = tableBody.closest('.relative');
      const tableRect = tableContainer?.getBoundingClientRect();

      if (!tableRect) return 0;

      const relativeTop = rect.top - tableRect.top;

      if (dropPosition === 'before') {
        return relativeTop - 2;
      } else if (dropPosition === 'inside') {
        return relativeTop; // Position at the start of the row
      } else {
        return relativeTop + rect.height - 2;
      }
    } catch {
      return 0;
    }
  }
</script>

<Card class="relative overflow-hidden">
  <!-- Drop indicator overlay -->
  {#if isDragging && dragOverIndex !== -1 && draggedIndex !== dragOverIndex && sortable}
    {#if dropPosition === 'inside'}
      <DropMarker
        inside
        class="inset-x-1 bottom-auto"
        style="top: {getDropIndicatorPosition(dragOverIndex) + 4}px; height: 40px;"
      />
    {:else}
      <DropMarker class="mx-2" style="top: {getDropIndicatorPosition(dragOverIndex)}px;" />
    {/if}
  {/if}

  <Table>
    <TableHeader class="bg-card sticky top-0 z-10">
      <TableRow class="hover:bg-transparent">
        {#if selectable}
          <TableHead class="w-10 pl-4">
            <Checkbox
              checked={isAllSelected}
              indeterminate={isSomeSelected}
              onCheckedChange={handleSelectAll}
              aria-label={m.table_select_all()}
            />
          </TableHead>
        {/if}
        {#each columns as column, columnIndex (column.key)}
          {#if !column.hidden}
            <TableHead
              class={[
                'text-muted-foreground text-xs font-semibold',
                columnIndex === 0 && firstPad,
                column.align === 'right' && 'text-right'
              ]}
              style={column.width
                ? `width: ${typeof column.width === 'string' ? column.width : column.width + 'px'}; ${typeof column.width === 'number' ? `min-width: ${column.width}px; max-width: ${column.width}px;` : ''}`
                : ''}
            >
              {#if columnIndex === 0}
                <!-- First column header with controls spacing -->
                <div class="flex items-center gap-2">
                  {#if nestable}
                    <!-- Space for expand/collapse -->
                    <div class="w-4 flex-shrink-0"></div>
                  {/if}

                  {#if sortable}
                    <!-- Space for drag handle -->
                    <div class="w-4 flex-shrink-0"></div>
                  {/if}

                  <!-- Header label -->
                  {#if column.sortable && onColumnSort}
                    <button
                      type="button"
                      class="hover:text-foreground text-muted-foreground flex items-center gap-1 font-medium"
                      onclick={() => onColumnSort?.(column.key)}
                    >
                      {column.label}
                      {#if sortBy === column.key}
                        {#if sortOrder === 'asc'}
                          <ChevronUp class="h-4 w-4" />
                        {:else}
                          <ChevronDown class="h-4 w-4" />
                        {/if}
                      {/if}
                    </button>
                  {:else}
                    {column.label}
                  {/if}
                </div>
              {:else}
                <!-- Regular column header -->
                {#if column.sortable && onColumnSort}
                  <button
                    type="button"
                    class="hover:text-foreground text-muted-foreground flex items-center gap-1 font-medium"
                    onclick={() => onColumnSort?.(column.key)}
                  >
                    {column.label}
                    {#if sortBy === column.key}
                      {#if sortOrder === 'asc'}
                        <ChevronUp class="h-4 w-4" />
                      {:else}
                        <ChevronDown class="h-4 w-4" />
                      {/if}
                    {/if}
                  </button>
                {:else}
                  {column.label}
                {/if}
              {/if}
            </TableHead>
          {/if}
        {/each}
        {#if rowActions}
          <TableHead class="w-24 pr-4"><span class="sr-only">{m.table_actions()}</span></TableHead>
        {/if}
      </TableRow>
    </TableHeader>
    <TableBody bind:ref={bodyEl}>
      {#if hierarchicalItems.length > 0}
        {#each hierarchicalItems as hierarchicalItem, index (hierarchicalItem.item.id)}
          {const item = $derived(hierarchicalItem.item)}
          <TableRow
            data-state={selectedItems.includes(item.id) ? 'selected' : ''}
            class={[
              'group',
              draggedIndex === index && 'opacity-50',
              onRowClick && 'cursor-pointer'
            ]}
            data-drop-index={index}
            ondragover={(e) => sortable && handleDragOver(e, index)}
            ondragleave={(e) => sortable && handleDragLeave(e)}
            ondrop={(e) => sortable && handleDrop(e, index)}
            onclick={onRowClick
              ? (e) => {
                  if (shouldIgnoreRowClick(e.target)) return;
                  onRowClick(item);
                }
              : undefined}
          >
            {#if selectable}
              <TableCell class={[cellY, 'pl-4']}>
                <Checkbox
                  bind:checked={
                    () => selectedItems.includes(item.id),
                    (checked) => {
                      onSelect?.(item.id, checked, shift);
                      shift = false;
                    }
                  }
                  onpointerdown={(e: PointerEvent) => (shift = e.shiftKey)}
                  disabled={isDeleteDisabled?.(item)}
                  aria-label={m.draggable_select_row()}
                />
              </TableCell>
            {/if}
            {#each columns as column, columnIndex (column.key)}
              {#if !column.hidden}
                <TableCell
                  class={[
                    cellY,
                    columnIndex === 0 && firstPad,
                    column.align === 'right' && 'text-right'
                  ]}
                  style={column.width
                    ? `width: ${typeof column.width === 'string' ? column.width : column.width + 'px'}; ${typeof column.width === 'number' ? `min-width: ${column.width}px; max-width: ${column.width}px;` : ''}`
                    : ''}
                >
                  {#if columnIndex === 0}
                    <!-- First column: the grip in a fixed column, as in the sortable lists,
                         then the fold arrow and title stepping in by level -->
                    <div class="flex items-center gap-2">
                      {#if sortable}
                        <div class="flex w-4 flex-shrink-0 items-center justify-center">
                          <button
                            draggable="true"
                            ondragstart={(e) => handleDragStart(e, index)}
                            ondragend={handleDragEnd}
                            {...touchFor(index)}
                            class="hover:bg-muted/50 cursor-grab touch-none rounded p-0.5 transition-colors hover:cursor-grabbing pointer-coarse:-m-2 pointer-coarse:p-2.5"
                          >
                            <GripVertical class="text-muted-foreground h-3.5 w-3.5" />
                            <span class="sr-only">{m.table_drag_to_reorder()}</span>
                          </button>
                        </div>
                      {/if}

                      {#if nestable}
                        {const name = $derived(item.title || item.name || '')}
                        <div
                          class="flex w-4 flex-shrink-0 items-center justify-center"
                          style="margin-left: {hierarchicalItem.level * 20}px;"
                        >
                          {#if hierarchicalItem.hasChildren}
                            <button
                              type="button"
                              class="text-muted-foreground hover:bg-muted hover:text-foreground rounded p-0.5"
                              aria-expanded={hierarchicalItem.isExpanded}
                              aria-label={hierarchicalItem.isExpanded
                                ? m.draggable_fold({ name })
                                : m.draggable_unfold({ name })}
                              onclick={() => fold.toggle(item.id)}
                            >
                              <ChevronRight
                                class={[
                                  'h-4 w-4 transition-transform',
                                  hierarchicalItem.isExpanded && 'rotate-90'
                                ]}
                              />
                            </button>
                          {/if}
                        </div>
                      {/if}

                      <!-- Content -->
                      <div class="min-w-0 flex-1 truncate">
                        {#if cellRenderer}
                          {@render cellRenderer(item, column)}
                        {:else}
                          {item[column.key] ?? '-'}
                        {/if}
                      </div>
                    </div>
                  {:else}
                    <!-- Regular cell -->
                    {#if cellRenderer}
                      {@render cellRenderer(item, column)}
                    {:else}
                      {item[column.key] ?? '-'}
                    {/if}
                  {/if}
                </TableCell>
              {/if}
            {/each}
            {#if rowActions}
              <TableCell class={[cellY, 'pr-3']}>
                <div
                  class="flex justify-end gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100"
                  data-row-click="ignore"
                >
                  {@render rowActions(item)}
                </div>
              </TableCell>
            {/if}
          </TableRow>
        {/each}
      {:else}
        <TableRow>
          <TableCell
            colspan={columns.length + (selectable ? 1 : 0) + (rowActions ? 1 : 0)}
            class="h-24 text-center"
          >
            <div class="flex justify-center">
              {#if empty}
                {@render empty()}
              {:else}
                <EmptyState inline text={m.table_no_results()} />
              {/if}
            </div>
          </TableCell>
        </TableRow>
      {/if}
    </TableBody>
  </Table>
  {#if footer}
    <div class="border-t px-4 py-3">{@render footer()}</div>
  {/if}
</Card>
