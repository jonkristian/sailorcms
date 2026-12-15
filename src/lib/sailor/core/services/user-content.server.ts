// A user's content when they're deleted, and content whose author is gone:
// handed to another user, or moved to the trash. Covers collection and
// global items and files, by their `author` and `last_modified_by` columns.

import { and, count, inArray, isNull, notInArray, or, type SQL } from 'drizzle-orm';
import { db } from '../db/index.server';
import { files, users } from '$sailor/generated/schema';
import { liveOnly } from '../db/soft-delete';
import { contentOf } from '../content/rows.server';
import { definitionSlugs } from '../content/definitions';
import { trashItems } from '../content/trash.server';

type ContentKind = 'collection' | 'global';
type Loose = any;

interface OwnedTable {
  /** Set for collections and globals, which go to the trash through `trashItems`. */
  scope?: { kind: ContentKind; slug: string };
  table: Loose;
}

/** Every table with an author or last editor: collection and global items, and files. */
function ownedTables(): OwnedTable[] {
  const out: OwnedTable[] = [{ table: files }];
  for (const kind of ['collection', 'global'] as const) {
    for (const slug of definitionSlugs(kind)) {
      const main = contentOf(kind, slug)?.main;
      if (main && ('author' in main || 'last_modified_by' in main)) {
        out.push({ scope: { kind, slug }, table: main });
      }
    }
  }
  return out;
}

/** Rows whose author is empty or no longer a user. */
function orphaned(table: Loose): SQL | undefined {
  return or(
    isNull(table.author),
    notInArray(table.author, db.select({ id: users.id }).from(users))
  );
}

/** Give everything `fromIds` wrote or last edited to `toId`. */
export async function handOverContent(fromIds: string[], toId: string): Promise<void> {
  if (fromIds.length === 0) return;
  await db.transaction(async (tx: Loose) => {
    for (const { table } of ownedTables()) {
      for (const column of ['author', 'last_modified_by']) {
        if (!(column in table)) continue;
        await tx
          .update(table)
          .set({ [column]: toId })
          .where(inArray(table[column], fromIds));
      }
    }
  });
}

/**
 * Move everything `userIds` wrote to the trash, restorable from Recovery.
 * Restored, it has no known author until it's reassigned.
 */
export async function trashUserContent(userIds: string[], byId: string | null): Promise<void> {
  if (userIds.length === 0) return;
  const now = new Date();
  for (const { scope, table } of ownedTables()) {
    if (!('author' in table)) continue;
    if (!scope) {
      await db
        .update(table)
        .set({ deleted_at: now, deleted_by: byId, updated_at: now })
        .where(and(inArray(table.author, userIds), liveOnly(table)));
      continue;
    }
    const rows: { id: string }[] = await db
      .select({ id: table.id })
      .from(table)
      .where(and(inArray(table.author, userIds), liveOnly(table)));
    await trashItems(
      scope.kind,
      scope.slug,
      rows.map((row) => row.id),
      byId
    );
  }
}

/** How many items and files, in the trash too, have no known author. */
export async function countOrphanedContent(): Promise<number> {
  let total = 0;
  for (const { table } of ownedTables()) {
    if (!('author' in table)) continue;
    const [row] = await db.select({ total: count() }).from(table).where(orphaned(table));
    total += Number(row?.total ?? 0);
  }
  return total;
}

/** Make `toId` the author of everything without a known one. Returns how many changed. */
export async function adoptOrphanedContent(toId: string): Promise<number> {
  let changed = 0;
  await db.transaction(async (tx: Loose) => {
    for (const { table } of ownedTables()) {
      if (!('author' in table)) continue;
      const rows = await tx
        .update(table)
        .set({ author: toId })
        .where(orphaned(table))
        .returning({ id: table.id });
      changed += rows.length;
    }
  });
  return changed;
}
