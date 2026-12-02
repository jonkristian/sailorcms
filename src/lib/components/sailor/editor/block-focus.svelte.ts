import { SvelteSet } from 'svelte/reactivity';

/**
 * Which blocks the editor is focused on. Empty means every block shows;
 * otherwise only these do, and the rest fold away until shown again.
 */
export class BlockFocus {
  readonly ids = new SvelteSet<string>();
  #last: string | null = null;

  get active() {
    return this.ids.size > 0;
  }

  has(id: string) {
    return this.ids.has(id);
  }

  /** Toggle one block, or with `range` select everything between it and the last one toggled. */
  toggle(id: string, order: string[], range = false) {
    const from = range && this.#last ? order.indexOf(this.#last) : -1;
    const to = order.indexOf(id);
    if (from !== -1 && to !== -1) {
      for (const each of order.slice(Math.min(from, to), Math.max(from, to) + 1))
        this.ids.add(each);
    } else if (this.ids.has(id)) {
      this.ids.delete(id);
    } else {
      this.ids.add(id);
    }
    this.#last = id;
  }

  /**
   * A click in the outline: just these, or every block again when they're all that
   * shows already. With `add` (Ctrl or Cmd) they join the focus, or leave it; with
   * `range` (Shift) everything from the last pick to this one joins.
   */
  pick(ids: string[], order: string[], { add = false, range = false } = {}) {
    if (range && ids.length === 1) return this.toggle(ids[0], order, true);
    if (add) {
      if (ids.length === 1) return this.toggle(ids[0], order);
      return this.toggleAll(ids);
    }
    const already = this.ids.size === ids.length && ids.every((id) => this.ids.has(id));
    this.clear();
    if (already) return;
    this.add(...ids);
    this.#last = ids.at(-1) ?? null;
  }

  /** Focus all of these, or none of them if they're all focused already. */
  toggleAll(ids: string[]) {
    if (ids.every((id) => this.ids.has(id))) this.remove(...ids);
    else this.add(...ids);
  }

  add(...ids: string[]) {
    for (const id of ids) this.ids.add(id);
  }

  remove(...ids: string[]) {
    for (const id of ids) this.ids.delete(id);
  }

  clear() {
    this.ids.clear();
    this.#last = null;
  }
}
