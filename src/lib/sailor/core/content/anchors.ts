// Anchors on blocks and groups: the id a link can jump to (#anchor).

import { slugify } from '../utils/common';
import { audiencesValue } from './audiences';

/**
 * An anchor as an element id: lowercase letters, digits and hyphens, so
 * `#Opening hours` and `#opening-hours` both link to `opening-hours`. Empty when unset.
 */
export function anchorId(anchor: unknown): string {
  if (typeof anchor !== 'string') return '';
  return slugify(anchor.replace(/^#+/, ''), { maxLength: 80 });
}

/**
 * Spread onto a block's wrapper: `id` from the anchor set in the block's settings, so
 * links can jump to it, and `data-audiences` with the audiences it's shown to. Either is
 * left out when unset.
 *
 * @example
 * ```svelte
 * <section {...blockAttrs(block)}>…</section>
 * ```
 */
export function blockAttrs(block: { anchor?: unknown; audiences?: unknown } | null | undefined): {
  id?: string;
  'data-audiences'?: string;
} {
  const attrs: { id?: string; 'data-audiences'?: string } = {};
  const id = anchorId(block?.anchor);
  if (id) attrs.id = id;
  const audiences = audiencesValue(block?.audiences);
  if (audiences) attrs['data-audiences'] = audiences;
  return attrs;
}
