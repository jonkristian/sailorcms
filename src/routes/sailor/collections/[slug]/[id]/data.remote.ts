// SvelteKit remote functions for individual collection items. Saves go to the
// save module (`core/content/save.server.ts`).

import { command, getRequestEvent } from '$app/server';
import { can } from 'sailorcms/core/security.server';
import { saveEntity, savedRow } from 'sailorcms/core/content/save.server';
import { restoreRevision as restore } from 'sailorcms/core/content/revisions.server';
import { TagService } from 'sailorcms/core/services/tag.server';
import { taggableType } from 'sailorcms/core/content/storage';

/**
 * Save a collection item: create or update, with its arrays, files,
 * relations, tags, blocks and block groups. Fields left out of `data` are not
 * touched. Returns the saved row and tags so the editor can pick up values
 * the save changed, such as a de-duplicated slug.
 */
export const saveCollection = command(
  'unchecked',
  async ({
    collectionSlug,
    itemId,
    data,
    locale,
    expected
  }: {
    collectionSlug: string;
    itemId: string;
    data: Record<string, unknown>;
    /** For localized collections: the translation to write. Defaults to the default locale. */
    locale?: string;
    /** The `updated_at` the editor loaded; a newer save fails with a conflict. Left out to overwrite. */
    expected?: Date | string | null;
  }) => {
    const { locals } = getRequestEvent();
    if (!locals.user?.id) return { success: false as const, error: 'Unauthorized' };
    const [create, update] = await Promise.all([
      can('create', 'content'),
      can('update', 'content')
    ]);
    if (!create && !update) return { success: false as const, error: 'Forbidden' };

    const result = await saveEntity({
      kind: 'collection',
      slug: collectionSlug,
      id: itemId,
      data,
      locale,
      user: locals.user,
      allow: { create, update },
      expected
    });
    if (!result.success) return result;

    const item = await savedRow({
      kind: 'collection',
      slug: collectionSlug,
      itemId: result.itemId,
      entityId: result.entityId
    });
    const tags = await TagService.getTagsForEntity(
      taggableType('collection', collectionSlug),
      result.entityId
    );
    return { ...result, item, tags };
  }
);

/** Restore a revision: its snapshot is saved back over the item, in its locale. */
export const restoreRevision = command('unchecked', async ({ id }: { id: string }) => {
  const { locals } = getRequestEvent();
  if (!locals.user?.id) return { success: false as const, error: 'Unauthorized' };
  if (!can('update', 'content')) return { success: false as const, error: 'Forbidden' };
  return restore(id, locals.user);
});
