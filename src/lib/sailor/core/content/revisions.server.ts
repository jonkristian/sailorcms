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

/**
 * Save revision `id`'s snapshot back over its item, in the locale it was
 * recorded in. The restore is itself a save, so it records a new revision.
 */
export async function restoreRevision(id: string, user: SaveUser): Promise<SaveResult> {
  const revision = await RevisionsService.get(id);
  if (!revision) return { success: false, error: 'Revision not found' };

  const [kind, slug] = revision.entity_type.split(':') as ['collection' | 'global', string];
  const definition = definitionOf(kind, slug);
  if (!definition) return { success: false, error: 'Unknown item type' };

  let itemId = revision.entity_id;
  let locale: string | undefined;
  if (definition.localized) {
    const translations = tables[localesTable(kind, slug)];
    const [row] = await db
      .select()
      .from(translations)
      .where(eq(translations.id, revision.entity_id))
      .limit(1);
    if (!row) return { success: false, error: 'The translation this revision belongs to is gone' };
    itemId = row[localesForeignKey(slug)];
    locale = row.locale;
  }

  return saveEntity({
    kind,
    slug,
    id: itemId,
    data: revision.data,
    locale,
    user,
    allow: { create: false, update: true }
  });
}
