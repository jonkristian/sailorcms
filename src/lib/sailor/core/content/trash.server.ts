// Moving collection and global items to the trash and back. Deleting is
// soft: the row stays, hidden from reads and search, until it's purged in
// Recovery. Shared by the admin and the MCP tools.

import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { db } from '../db/index.server';
import { liveOnly } from '../db/soft-delete';
import { SearchIndexService } from '../services/search-index.server';
import { contentOf, translationsOf } from './rows.server';

type ContentKind = 'collection' | 'global';

/** Move live items to the trash. Returns the ids that were moved. */
export async function trashItems(
  kind: ContentKind,
  slug: string,
  ids: string[],
  userId: string | null
): Promise<string[]> {
  const main = contentOf(kind, slug)?.main;
  if (!main || ids.length === 0) return [];
  const now = new Date();
  const trashed: { id: string }[] = await db
    .update(main)
    .set({
      deleted_at: now,
      deleted_by: userId,
      ...('updated_at' in main ? { updated_at: now } : {})
    })
    .where(and(inArray(main.id, ids), liveOnly(main)))
    .returning({ id: main.id });
  for (const { id } of trashed) await SearchIndexService.onDeleteSafe(kind, slug, id);
  return trashed.map((row) => row.id);
}

/**
 * Take items out of the trash. Where order and nesting live on the main row,
 * they come back at the root, after the other items, since their parent may
 * be gone. Returns the ids that were restored.
 */
export async function restoreItems(
  kind: ContentKind,
  slug: string,
  ids: string[]
): Promise<string[]> {
  const main = contentOf(kind, slug)?.main;
  if (!main || ids.length === 0) return [];
  const inTrash: { id: string }[] = await db
    .select({ id: main.id })
    .from(main)
    .where(and(inArray(main.id, ids), isNotNull(main.deleted_at)));
  if (inTrash.length === 0) return [];

  let sort = 0;
  if ('sort' in main) {
    const [row] = await db.select({ max: sql<number>`coalesce(max(${main.sort}), 0)` }).from(main);
    sort = Number(row?.max ?? 0);
  }
  for (const { id } of inTrash) {
    await db
      .update(main)
      .set({
        deleted_at: null,
        deleted_by: null,
        ...('updated_at' in main ? { updated_at: new Date() } : {}),
        ...('sort' in main ? { sort: ++sort } : {}),
        ...('parent_id' in main ? { parent_id: null } : {})
      })
      .where(eq(main.id, id));
    await SearchIndexService.onSaveSafe(kind, slug, id);
  }
  return inTrash.map((row) => row.id);
}

/** The items among `ids` with a published translation (or published, when not localized). */
export async function publishedItems(
  kind: ContentKind,
  slug: string,
  ids: string[]
): Promise<Set<string>> {
  const source = contentOf(kind, slug);
  if (!source || ids.length === 0) return new Set();
  if (source.localized) {
    const translations = await translationsOf(kind, slug, ids);
    return new Set(
      [...translations]
        .filter(([, list]) => list.some((t) => t.status === 'published'))
        .map(([id]) => id)
    );
  }
  const { main } = source;
  if (!('status' in main)) return new Set();
  const rows: { id: string }[] = await db
    .select({ id: main.id })
    .from(main)
    .where(and(inArray(main.id, ids), eq(main.status, 'published')));
  return new Set(rows.map((row) => row.id));
}
