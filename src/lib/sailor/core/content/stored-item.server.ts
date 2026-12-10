// An item as it is stored, shaped as the admin editor saves it: what a
// revision records and what the MCP tools read and send back.

import { collectionSnapshot } from './editor-snapshot';
import { loadCollectionItem } from '../data/loaders/collection-item.server';
import { loadGlobalItem } from '../data/loaders/global-item.server';

export interface StoredItem {
  /** The row its revisions hang off: the translation when localized, else the item. */
  entityId: string;
  /** The save payload: its fields, and for collections its blocks and block groups. */
  data: Record<string, unknown>;
}

/**
 * A collection item or global in one locale, or null when it isn't stored
 * (no such item, or no translation in that locale yet). Flat globals ignore
 * `id`. Throws when the type doesn't exist.
 */
export async function loadStoredItem(
  kind: 'collection' | 'global',
  slug: string,
  id: string,
  locale: string | null,
  user: { id: string } | null
): Promise<StoredItem | null> {
  const opts = { slug, itemId: id, user, locale: locale ?? undefined };
  if (kind === 'collection') {
    const loaded = await loadCollectionItem({ ...opts, revisions: false });
    if (loaded.isNewItem || loaded.page._localePrefilledFrom) return null;
    return {
      entityId: loaded.page._localeId ?? loaded.page.id,
      data: collectionSnapshot({
        ...loaded.page,
        blocks: loaded.blocks,
        blockGroups: loaded.blockGroups
      })
    };
  }
  const loaded = await loadGlobalItem(opts);
  if (loaded.isNewItem) return null;
  return { entityId: loaded.item._localeId ?? loaded.item.id, data: loaded.item };
}
