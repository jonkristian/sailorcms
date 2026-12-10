// Restoring a revision: its snapshot saved back over the item it belongs to.
// Recording lives with the save module's after-save steps (`recordRevision`).

import { eq } from 'drizzle-orm';
import { db } from '../db/index.server';
import * as schema from '$sailor/generated/schema';
import { RevisionsService } from '../services/revisions.server';
import { saveEntity } from './save.server';
import type { SaveResult, SaveUser } from './save';
import { definitionOf } from './definitions';
import { localesForeignKey, localesTable } from './storage';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const tables = schema as Record<string, any>;

/** The item a revision belongs to, and the locale it was recorded in. */
export interface RevisionItem {
  kind: 'collection' | 'global';
  slug: string;
  itemId: string;
  locale: string | null;
  data: Record<string, unknown>;
}

/** Revision `id` with the item it restores into, or an error saying why there is none. */
export async function revisionItem(id: string): Promise<RevisionItem | { error: string }> {
  const revision = await RevisionsService.get(id);
  if (!revision) return { error: 'Revision not found' };

  const [kind, slug] = revision.entity_type.split(':') as ['collection' | 'global', string];
  const definition = definitionOf(kind, slug);
  if (!definition) return { error: 'Unknown item type' };
  if (!definition.localized) {
    return { kind, slug, itemId: revision.entity_id, locale: null, data: revision.data };
  }

  const translations = tables[localesTable(kind, slug)];
  const [row] = await db
    .select()
    .from(translations)
    .where(eq(translations.id, revision.entity_id))
    .limit(1);
  if (!row) return { error: 'The translation this revision belongs to is gone' };
  return {
    kind,
    slug,
    itemId: row[localesForeignKey(slug)],
    locale: row.locale,
    data: revision.data
  };
}

/**
 * Save revision `id`'s snapshot back over its item, in the locale it was
 * recorded in. The restore is itself a save, so it records a new revision.
 */
export async function restoreRevision(id: string, user: SaveUser): Promise<SaveResult> {
  const item = await revisionItem(id);
  if ('error' in item) return { success: false, error: item.error };
  return saveEntity({
    kind: item.kind,
    slug: item.slug,
    id: item.itemId,
    data: item.data,
    locale: item.locale,
    user,
    allow: { create: false, update: true }
  });
}
