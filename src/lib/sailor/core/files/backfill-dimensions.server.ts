// Fill in `width` / `height` for images stored before the columns existed,
// or imported from storage without being read.

import { and, eq, isNull, like } from 'drizzle-orm';
import { db } from '../db/index.server';
import { files as filesTable } from '$sailor/generated/schema';
import { ImageEditService } from '../services/image-edit.server';
import { readImageDimensions } from './dimensions.server';

export interface BackfillResult {
  updated: number;
  /** Images sharp could not read, e.g. a format without a size. */
  unreadable: number;
  /** Images whose stored blob could not be fetched. */
  failed: { id: string; name: string; error: string }[];
}

/** Read every image without a stored size and record it. */
export async function backfillImageDimensions(): Promise<BackfillResult> {
  const rows: { id: string; name: string; mime_type: string; path: string; url: string }[] =
    await db
      .select({
        id: filesTable.id,
        name: filesTable.name,
        mime_type: filesTable.mime_type,
        path: filesTable.path,
        url: filesTable.url
      })
      .from(filesTable)
      .where(and(like(filesTable.mime_type, 'image/%'), isNull(filesTable.width)));

  const result: BackfillResult = { updated: 0, unreadable: 0, failed: [] };
  for (const row of rows) {
    let source: Buffer;
    try {
      source = await ImageEditService.readSource(row.path, row.url);
    } catch (error) {
      result.failed.push({
        id: row.id,
        name: row.name,
        error: error instanceof Error ? error.message : String(error)
      });
      continue;
    }
    const dimensions = await readImageDimensions(source, row.mime_type);
    if (!dimensions.width) {
      result.unreadable++;
      continue;
    }
    await db.update(filesTable).set(dimensions).where(eq(filesTable.id, row.id));
    result.updated++;
  }
  return result;
}
