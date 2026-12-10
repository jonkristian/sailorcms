// On-page editing saves one field at a time; the revision it records is the
// whole item, read back after the save and shaped as the admin editor would
// have sent it, so restoring it in the admin works like any other revision.

import { loadCollectionItem } from '../data/loaders/collection-item.server';
import { loadGlobalItem } from '../data/loaders/global-item.server';
import { collectionSnapshot } from '../content/editor-snapshot';
import { recordRevision } from '../content/save.server';
import type { SaveUser } from '../content/save';
import { log } from '../utils/logger';
import type { EditTarget } from './edit-ref';

/**
 * Record a revision of `owner` as it now is. For a block, `blockId` must be
 * one of the item's blocks, so a block can only revise the page it is on.
 */
export async function recordItemRevision(
  owner: EditTarget,
  user: SaveUser,
  blockId?: string
): Promise<void> {
  try {
    const locale = owner.locale ?? undefined;
    if (owner.kind === 'collection') {
      const loaded = await loadCollectionItem({ slug: owner.slug, itemId: owner.id, user, locale });
      if (loaded.isNewItem || loaded.page._localePrefilledFrom) return;
      if (blockId && !loaded.blocks.some((block) => block.id === blockId)) return;
      const page: Record<string, unknown> = {
        ...loaded.page,
        blocks: loaded.blocks,
        blockGroups: loaded.blockGroups
      };
      const entityId = loaded.page._localeId ?? loaded.page.id;
      if (!entityId) return;
      await recordRevision('collection', owner.slug, entityId, collectionSnapshot(page), user);
    } else if (owner.kind === 'global' && !blockId) {
      const loaded = await loadGlobalItem({ slug: owner.slug, itemId: owner.id, user, locale });
      if (loaded.isNewItem) return;
      const entityId = loaded.item._localeId ?? loaded.item.id;
      if (entityId) await recordRevision('global', owner.slug, entityId, loaded.item, user);
    }
  } catch (error) {
    log.error('Failed to record on-page revision', { owner }, error as Error);
  }
}
