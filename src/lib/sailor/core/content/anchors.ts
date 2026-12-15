// Anchors on blocks and groups: the id a link can jump to (#anchor).

import { slugify } from '../utils/common';

/**
 * An anchor as an element id: lowercase letters, digits and hyphens, so
 * `#Opening hours` and `#opening-hours` both link to `opening-hours`. Empty when unset.
 */
export function anchorId(anchor: unknown): string {
  if (typeof anchor !== 'string') return '';
  return slugify(anchor.replace(/^#+/, ''), { maxLength: 80 });
}

/**
 * Spread onto a block's wrapper so links can jump to it: `{ id }` from the
 * anchor set in the block's settings, or nothing.
 *
 * @example
 * ```svelte
 * <section {...blockAttrs(block)}>…</section>
 * ```
 */
export function blockAttrs(block: { anchor?: unknown } | null | undefined): { id?: string } {
  const id = anchorId(block?.anchor);
  return id ? { id } : {};
}
