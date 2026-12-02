import { untrack } from 'svelte';
import { SvelteSet } from 'svelte/reactivity';
import { uiPreference, setUiPreference } from './ui-preferences.svelte';

/**
 * Which items of a list are open: a tree's parents, or an inline list's rows. A list
 * starts all open or all shut, and only the items turned the other way are kept. With a
 * `key` they're remembered for the user, so a long tree stays the way it was left.
 * The header's open or close all button reads `allOpen` and calls `setAll`.
 */
export class FoldState {
  readonly #turned: SvelteSet<string>;
  readonly #key: string | undefined;
  readonly #startOpen: boolean;
  readonly #ids: () => string[];

  constructor(options: { key?: string; startOpen: boolean; ids: () => string[] }) {
    this.#key = options.key;
    this.#startOpen = options.startOpen;
    this.#ids = options.ids;
    const key = options.key;
    this.#turned = new SvelteSet(key ? untrack(() => uiPreference('folds')?.[key]) : []);
  }

  isOpen(id: string) {
    return this.#turned.has(id) !== this.#startOpen;
  }

  toggle(id: string) {
    if (!this.#turned.delete(id)) this.#turned.add(id);
    this.#save();
  }

  /** Open one, e.g. a parent something was just dropped into. */
  open(id: string) {
    if (!this.isOpen(id)) this.toggle(id);
  }

  /** Whether anything can fold at all, so there's something to open or close. */
  get any() {
    return this.#ids().length > 0;
  }

  /** Whether every item that can fold is open. */
  get allOpen() {
    const ids = this.#ids();
    return ids.length > 0 && ids.every((id) => this.isOpen(id));
  }

  setAll(open: boolean) {
    this.#turned.clear();
    if (open !== this.#startOpen) for (const id of this.#ids()) this.#turned.add(id);
    this.#save();
  }

  #save() {
    if (!this.#key) return;
    setUiPreference('folds', { ...uiPreference('folds'), [this.#key]: [...this.#turned] });
  }
}

/** The ids of items that have children, from their `parent_id`s. */
export function parentIds(items: { id: string; parent_id?: string | null }[]): string[] {
  const ids = new Set(items.map((item) => item.id));
  const parents = new Set<string>();
  for (const item of items) {
    if (item.parent_id && item.parent_id !== item.id && ids.has(item.parent_id)) {
      parents.add(item.parent_id);
    }
  }
  return [...parents];
}
