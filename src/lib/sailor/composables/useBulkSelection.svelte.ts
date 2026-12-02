import { afterNavigate } from '$app/navigation';

/**
 * A click on a row's checkbox: ticks or unticks `ids` (a row, or a group and everything
 * in it). Ticking with `range` (Shift held) ticks every row in `order` from the last
 * one clicked to this one as well.
 */
export function toggleSelection(
  selected: string[],
  ids: string[],
  checked: boolean,
  range?: { order: string[]; last: string | null }
): string[] {
  const from = range?.last ? range.order.indexOf(range.last) : -1;
  const to = range ? range.order.indexOf(ids[0]) : -1;
  if (checked && from !== -1 && to !== -1) {
    const span = range!.order.slice(Math.min(from, to), Math.max(from, to) + 1);
    return [...new Set([...selected, ...span, ...ids])];
  }
  return checked ? [...new Set([...selected, ...ids])] : selected.filter((id) => !ids.includes(id));
}

/**
 * Composable for managing bulk selection state and handlers.
 *
 * Pass `resetOnPathnameChange: true` to auto-clear the selection whenever
 * the URL pathname changes — this is what lets `/sailor/collections/[slug]`
 * and similar param-only routes drop their selection on slug change.
 * Without it, SvelteKit reuses the page component across slugs and the
 * previous IDs stay selected against a now-different list. Pagination
 * (query-param-only navigation) leaves the pathname unchanged, so
 * selection survives `?page=N` transitions as expected.
 *
 * ```ts
 * const selection = useBulkSelection(() => items, {
 *   resetOnPathnameChange: true
 * });
 * ```
 */
export function useBulkSelection<T extends { id: string }>(
  itemsOrGetter: T[] | (() => T[]),
  options?: { resetOnPathnameChange?: boolean }
) {
  let selectedItems: string[] = $state([]);

  const items = $derived(typeof itemsOrGetter === 'function' ? itemsOrGetter() : itemsOrGetter);

  if (options?.resetOnPathnameChange) {
    afterNavigate(({ from, to }) => {
      if (from && to && from.url.pathname !== to.url.pathname) {
        selectedItems = [];
      }
    });
  }

  let lastSelected: string | null = null;

  /** A row's checkbox, with Shift for a range; see `toggleSelection`. */
  function handleSelect(id: string, selected: boolean, range = false) {
    selectedItems = toggleSelection(
      liveSelected,
      [id],
      selected,
      range ? { order: items.map((item) => item.id), last: lastSelected } : undefined
    );
    lastSelected = id;
  }

  function handleSelectAll(selected: boolean) {
    if (selected) {
      selectedItems = items.map((item) => item.id);
    } else {
      selectedItems = [];
    }
  }

  function clearSelection() {
    selectedItems = [];
  }

  function isSelected(id: string) {
    return selectedItems.includes(id);
  }

  // Intersect the raw selection with the current items list so deletions
  // (purge / restore / external invalidate) don't leave ghost ids in
  // `selectedItems` / `selectedCount` — fixes the "3 av 0 valgt" stale
  // bulk-action bar after a successful purge.
  const liveSelected = $derived.by(() => {
    const live = new Set(items.map((item) => item.id));
    return selectedItems.filter((id) => live.has(id));
  });

  return {
    get selectedItems() {
      return liveSelected;
    },
    get selectedCount() {
      return liveSelected.length;
    },
    get totalCount() {
      return items.length;
    },
    handleSelect,
    handleSelectAll,
    clearSelection,
    isSelected
  };
}
