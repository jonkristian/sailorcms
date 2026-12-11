// Reading and describing the files library: shared by the admin's file
// remotes and the MCP file tools.

import { and, count, desc, eq, inArray, isNotNull, like, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../db/index.server';
import { files as filesTable } from '$sailor/generated/schema';
import type { File as FileType } from '$sailor/generated/types';
import { liveOnly } from '../db/soft-delete';
import { StorageProviderFactory } from '../services/storage-provider.server';
import { unusedFileIds } from './file-usage.server';

export type FileKind = 'image' | 'document' | 'all';

export interface ListFilesOptions {
  limit?: number;
  offset?: number;
  /** Matches the name, and with `inText` also the title and alt text. */
  search?: string;
  inText?: boolean;
  type?: FileKind;
  /** Only files no content uses. */
  unused?: boolean;
  /** Files in the trash instead of live ones. */
  deleted?: boolean;
  /** These files, deleted ones included, instead of a filtered page. */
  ids?: string[];
}

/** Fill in the public URL of files stored without one. */
async function withUrls(rows: FileType[]): Promise<FileType[]> {
  if (rows.every((file) => file.url)) return rows;
  const storage = await StorageProviderFactory.getProvider();
  return Promise.all(
    rows.map(async (file) =>
      file.url ? file : { ...file, url: await storage.getPublicUrl(file.path) }
    )
  );
}

/** A page of live files, newest first, or the files with `ids`. */
export async function listFiles(
  options: ListFilesOptions = {}
): Promise<{ files: FileType[]; total: number }> {
  const {
    limit = 50,
    offset = 0,
    search,
    inText = false,
    type = 'all',
    unused,
    deleted,
    ids
  } = options;
  if (ids?.length) {
    const rows = await db
      .select()
      .from(filesTable)
      .where(inArray(filesTable.id, ids))
      .orderBy(desc(filesTable.created_at));
    return { files: await withUrls(rows), total: rows.length };
  }

  const where: SQL[] = [deleted ? isNotNull(filesTable.deleted_at) : liveOnly(filesTable)];
  if (unused) {
    const unusedIds = await unusedFileIds();
    if (unusedIds.length === 0) return { files: [], total: 0 };
    where.push(inArray(filesTable.id, unusedIds));
  }
  if (type === 'image') where.push(like(filesTable.mime_type, 'image/%'));
  if (type === 'document') {
    where.push(
      sql`${filesTable.mime_type} NOT LIKE 'image/%' AND ${filesTable.mime_type} NOT LIKE 'video/%'`
    );
  }
  if (search) {
    const pattern = `%${search}%`;
    where.push(
      inText
        ? (or(
            like(filesTable.name, pattern),
            like(filesTable.title, pattern),
            like(filesTable.alt, pattern)
          ) as SQL)
        : like(filesTable.name, pattern)
    );
  }

  const [totals, rows] = await Promise.all([
    db
      .select({ count: count() })
      .from(filesTable)
      .where(and(...where)),
    db
      .select()
      .from(filesTable)
      .where(and(...where))
      .orderBy(desc(deleted ? filesTable.deleted_at : filesTable.created_at))
      .limit(limit)
      .offset(offset)
  ]);
  return { files: await withUrls(rows), total: Number(totals[0]?.count ?? 0) };
}

export interface FileDetails {
  alt?: string;
  title?: string;
  description?: string;
}

/** Set a file's alt text, title or description. Returns the updated file, or null when there's none. */
export async function updateFileDetails(
  id: string,
  details: FileDetails
): Promise<FileType | null> {
  const changes = Object.fromEntries(
    (['alt', 'title', 'description'] as const)
      .filter((key) => details[key] !== undefined)
      .map((key) => [key, details[key]])
  );
  const [row] = await db
    .update(filesTable)
    .set({ ...changes, updated_at: new Date() })
    .where(eq(filesTable.id, id))
    .returning();
  return row ?? null;
}

/**
 * Move a file to the trash: hidden from the library, restorable from the
 * admin. The stored file stays until the trash is emptied. Returns false
 * when there is no such live file.
 */
export async function trashFile(id: string, userId: string | null): Promise<boolean> {
  const now = new Date();
  const trashed = await db
    .update(filesTable)
    .set({ deleted_at: now, deleted_by: userId, updated_at: now })
    .where(and(eq(filesTable.id, id), liveOnly(filesTable)))
    .returning({ id: filesTable.id });
  return trashed.length > 0;
}

/** Take files out of the trash. Returns the ids that were restored. */
export async function restoreFiles(ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const restored = await db
    .update(filesTable)
    .set({ deleted_at: null, deleted_by: null, updated_at: new Date() })
    .where(and(inArray(filesTable.id, ids), isNotNull(filesTable.deleted_at)))
    .returning({ id: filesTable.id });
  return restored.map((row: { id: string }) => row.id);
}
