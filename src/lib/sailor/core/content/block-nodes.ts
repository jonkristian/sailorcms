import { blockGroupColumns } from '$sailor/generated/block-groups';
import type { BlockGroupSettings, BlockTypes } from '$sailor/generated/types';
import { createAttachmentKey } from 'svelte/attachments';
import { getAudienceConfig } from '../settings/audiences';
import { anchorAttrs, type AnchorAttrs } from './anchors';
import { anchorFor } from './audience-page';

export { anchorId } from './anchors';
export { audiencesOf, shownTo, visibleBlocks } from './audiences';

/**
 * Keeps a one-sided block's id right for the side showing. Svelte sets attributes again
 * when the block changes, and this runs after it, so the id doesn't fall back to the
 * default side's.
 */
function keepAnchor(element: Element): void {
  const side = element.ownerDocument.documentElement.getAttribute('data-audience');
  const anchor = element.getAttribute('data-anchor');
  if (side && anchor) element.id = anchorFor(anchor, element.getAttribute('data-audiences'), side);
}

/** Anchor and audience attributes for a block or group, with the id kept for the side showing. */
function sideAttrs(node: { anchor?: unknown; audiences?: unknown } | null | undefined) {
  const attrs: AnchorAttrs & { [key: symbol]: (element: Element) => void } = {
    ...anchorAttrs(node, getAudienceConfig()?.default)
  };
  if (attrs['data-anchor']) attrs[createAttachmentKey()] = keepAnchor;
  return attrs;
}

/**
 * Spread onto a block's wrapper: `id` from the anchor set in the block's settings, so
 * links can jump to it, and `data-audiences` with the sides it's shown to, which the
 * page's CSS uses to show only the visitor's side. Either is left out when unset.
 *
 * @example
 * ```svelte
 * <section {...blockAttrs(block)}>…</section>
 * ```
 */
export function blockAttrs(block: { anchor?: unknown; audiences?: unknown } | null | undefined) {
  return sideAttrs(block);
}

// Pure, client-safe block types + guard. These live here (not in
// `core/data/read/blocks.ts`, which pulls in `db`) so `.svelte` components can
// discriminate group nodes without dragging server code into the client bundle.

export interface BlockWithRelations {
  id: string;
  // Generic `string`, for blocks read without knowing their collection. Reads of
  // a known collection give the generated `BlockTypes` union instead, which
  // narrows on `blockType`.
  blockType: string;
  collection_id: string;
  group_id?: string | null;
  sort: number;
  /** The id a link can jump to (`#anchor`), set in the block's settings. */
  anchor?: string | null;
  /** The audiences it's shown to, separated by spaces; empty for everyone. */
  audiences?: string | null;
  created_at: Date;
  updated_at: Date;
  [key: string]: any; // Dynamic fields from the block
}

// A group node in the assembled block tree. `_type: 'group'` is the
// discriminator consumers branch on; the normalized config columns are spread
// on directly, and `blocks` holds the ordered child blocks.
export interface BlockGroupNode {
  _type: 'group';
  id: string;
  sort: number;
  blocks: BlockWithRelations[];
  [key: string]: any; // Config columns: layout, columns, gap, …
}

export type BlockOrGroup = BlockWithRelations | BlockGroupNode;

/**
 * A group in the block tree with its blocks and settings typed: what
 * `getCollections` gives for a known collection with `includeBlocks: 'grouped'`. Narrow a block with
 * `switch (block.blockType)`.
 */
export interface TypedBlockGroup extends BlockGroupSettings {
  _type: 'group';
  id: string;
  sort: number;
  blocks: BlockTypes[];
}

/** A node of the typed block tree: a block of one of the project's templates, or a group. */
export type TypedBlockOrGroup = BlockTypes | TypedBlockGroup;

/** Type guard: is this tree node a group container? */
export function isBlockGroup(node: TypedBlockOrGroup): node is TypedBlockGroup;
export function isBlockGroup(node: BlockOrGroup): node is BlockGroupNode;
export function isBlockGroup(node: BlockOrGroup | TypedBlockOrGroup): boolean {
  return (node as { _type?: string })?._type === 'group';
}

/**
 * Render aid for block groups — **mechanical, not opinionated**. Maps a group
 * node's configured values onto spreadable `data-*` attributes, derived from
 * your template's `blocks.groups.fields` (via the generated `blockGroupColumns`),
 * so it tracks exactly the fields you define and bakes in **zero** styling.
 *
 * Spread onto your group wrapper and target the attributes from your own CSS —
 * every visual decision (what `gap=4` or `layout=grid` means, responsive
 * stacking, full-bleed) lives in your stylesheet, written once.
 *
 * Underscored keys become hyphenated attrs (`background_color` → `data-background-color`).
 * Empty / null / false values are skipped. The group's anchor becomes its `id`, and its
 * audiences `data-audiences`, as `blockAttrs` gives a block.
 *
 * @example
 * ```svelte
 * <div class="group" {...blockGroupAttrs(node)}>
 *   {#each node.blocks as b}<MyBlock block={b} />{/each}
 * </div>
 * ```
 * ```css
 * .group[data-layout='grid']  { display: grid; grid-template-columns: repeat(var(--cols, 1), 1fr); }
 * .group[data-layout='flex']  { display: flex; }
 * .group[data-columns='2']    { --cols: 2; }
 * .group[data-gap='4']        { gap: 1rem; }
 * .group[data-padding='large']{ padding: 4rem; }
 * @media (max-width: 640px) { .group { grid-template-columns: 1fr; } }
 * ```
 */
export function blockGroupAttrs(
  group: Record<string, any> | null | undefined
): Record<string, string> {
  const attrs: Record<string, string> = {};
  if (!group) return attrs;
  Object.assign(attrs, sideAttrs(group));
  for (const key of blockGroupColumns) {
    const v = group[key];
    if (key === 'anchor' || key === 'audiences') continue;
    if (v === null || v === undefined || v === '' || v === false) continue;
    attrs[`data-${key.replace(/_/g, '-')}`] = String(v);
  }
  return attrs;
}
