import { browser } from '$app/env';
import type { Component } from 'svelte';
import Box from '@lucide/svelte/icons/box';
import { getLucideIcon } from 'sailorcms/core/ui/lucide-icon';
import { adminFieldLabel } from 'sailorcms/core/ui/field-text';

/** A block type the editor can add, as the collection item loader provides it. */
export interface BlockOption {
  slug: string;
  name: string;
  description?: string | null;
  /** A Lucide name from the template, or a component for options the editor adds. */
  icon?: string | Component | null;
  category?: string | null;
  options?: { titleField?: string };
  fields: Record<string, any>;
}

/** One block on the page route: what it is and a short summary of its content. */
export interface RouteStop {
  id: string;
  name: string;
  summary: string;
  /** The block type's icon. */
  icon?: Component;
  /** The block group it sits in, if any. */
  group: string | null;
}

/** The template's icon, or a plain box when it doesn't declare one. */
export function blockIcon(option: Pick<BlockOption, 'icon'> | undefined | null): Component {
  const icon = option?.icon;
  if (typeof icon === 'function') return icon;
  return getLucideIcon(icon) ?? (Box as unknown as Component);
}

/** Labels of the fields an editor fills in, skipping hidden ones. */
export function blockFieldLabels(option: BlockOption): string[] {
  return Object.entries(option.fields ?? {})
    .filter(([, field]) => !field?.hidden)
    .map(([key, field]) => adminFieldLabel(key, field));
}

const RECENT_KEY = 'sailor:recent-blocks';
const RECENT_MAX = 3;

/**
 * Block types this browser added most recently, newest first. Nothing on the server:
 * Node has a `localStorage` too, and touching it while rendering prints a warning.
 */
export function recentBlockSlugs(): string[] {
  if (!browser) return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((s) => typeof s === 'string') : [];
  } catch {
    return [];
  }
}

export function rememberBlock(slug: string) {
  try {
    const next = [slug, ...recentBlockSlugs().filter((s) => s !== slug)].slice(0, RECENT_MAX);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Storage can be unavailable (private mode, quota); recents are a nicety.
  }
}

/** Route stop id of the card holding the item's main fields, which comes before the blocks. */
export const DETAILS_ID = 'details';

/**
 * A block's content for a copy. Array items lose their ids, so saving the copy
 * creates new rows instead of taking over the original's. The anchor stays with the
 * original, since two blocks can't share an id. Pass a plain object, not a
 * `$state` proxy (use `$state.snapshot`).
 */
export function copyBlockContent(content: Record<string, any>): Record<string, any> {
  const copy = structuredClone(content);
  delete copy.anchor;
  for (const [key, value] of Object.entries(copy)) {
    if (Array.isArray(value)) {
      copy[key] = value.map((item) =>
        item && typeof item === 'object' && !Array.isArray(item)
          ? Object.fromEntries(Object.entries(item).filter(([k]) => k !== 'id'))
          : item
      );
    }
  }
  return copy;
}

/** A block as it travels on the clipboard: its type and a copy of its content. */
export interface ClipboardBlock {
  blockType: string;
  content: Record<string, any>;
}

const CLIPBOARD_KIND = 'sailor/blocks';

/** Blocks as clipboard text, which another page (or another tab) can paste. */
export function blocksToClipboard(blocks: ClipboardBlock[]): string {
  return JSON.stringify({
    kind: CLIPBOARD_KIND,
    blocks: blocks.map((block) => ({
      blockType: block.blockType,
      content: copyBlockContent(block.content)
    }))
  });
}

/** The blocks in clipboard text, or null when it's anything else. */
export function blocksFromClipboard(text: string): ClipboardBlock[] | null {
  if (!text.includes(CLIPBOARD_KIND)) return null;
  try {
    const parsed = JSON.parse(text);
    if (parsed?.kind !== CLIPBOARD_KIND || !Array.isArray(parsed.blocks)) return null;
    return parsed.blocks.filter(
      (block: any) =>
        typeof block?.blockType === 'string' &&
        block.content &&
        typeof block.content === 'object' &&
        !Array.isArray(block.content)
    );
  } catch {
    return null;
  }
}
