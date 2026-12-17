// Anchors on blocks and groups: the id a link can jump to (#anchor).

import { slugify } from '../utils/common';
import { audiencesValue } from './audiences';
import { anchorFor } from './audience-page';

/**
 * An anchor as an element id: lowercase letters, digits and hyphens, so
 * `#Opening hours` and `#opening-hours` both link to `opening-hours`. Empty when unset.
 */
export function anchorId(anchor: unknown): string {
  if (typeof anchor !== 'string') return '';
  return slugify(anchor.replace(/^#+/, ''), { maxLength: 80 });
}

export interface AnchorAttrs {
  id?: string;
  'data-anchor'?: string;
  'data-audiences'?: string;
}

/**
 * A block's or group's anchor and audiences as attributes: `id` from the anchor, and
 * `data-audiences` with the sides it's shown to. A one-sided block that isn't for
 * `defaultSide` gets its side added to the id (`features--developers`), so the default
 * side's block owns the plain id, and keeps the anchor in `data-anchor` for the switch.
 */
export function anchorAttrs(
  node: { anchor?: unknown; audiences?: unknown } | null | undefined,
  defaultSide?: string | null
): AnchorAttrs {
  const attrs: AnchorAttrs = {};
  const id = anchorId(node?.anchor);
  const audiences = defaultSide ? audiencesValue(node?.audiences) : null;
  if (audiences) attrs['data-audiences'] = audiences;
  if (id && audiences) {
    attrs.id = anchorFor(id, audiences, defaultSide!);
    attrs['data-anchor'] = id;
  } else if (id) {
    attrs.id = id;
  }
  return attrs;
}
