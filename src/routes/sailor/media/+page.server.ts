import { error } from '@sveltejs/kit';
import { db } from 'sailorcms/core/db/index.server';
import { files as filesTable, users, tags, taggables } from '$sailor/generated/schema';
import { and, asc, count, desc, eq, gt, inArray, like, notInArray, or, sql } from 'drizzle-orm';
import { log } from 'sailorcms/core/utils/logger';
import { TagService } from 'sailorcms/core/services/tag.server';
import { StorageProviderFactory } from 'sailorcms/core/services/storage-provider.server';
import { liveOnly } from 'sailorcms/core/db/soft-delete';
import { usedFileIds } from 'sailorcms/core/files/file-usage.server';
import type { Pagination } from 'sailorcms/core/types';

/** Files over this many bytes are listed under "Over 5 MB". */
const LARGE = 5 * 1024 * 1024;

const isImage = like(filesTable.mime_type, 'image/%');
const isVideo = like(filesTable.mime_type, 'video/%');
const noAlt = and(isImage, or(sql`${filesTable.alt} IS NULL`, eq(filesTable.alt, '')));

const TYPES = {
  image: isImage,
  video: isVideo,
  document: sql`${filesTable.mime_type} NOT LIKE 'image/%' AND ${filesTable.mime_type} NOT LIKE 'video/%'`
} as const;

const SORTS = {
  newest: desc(filesTable.created_at),
  oldest: asc(filesTable.created_at),
  name: asc(filesTable.name),
  largest: desc(filesTable.size)
} as const;

export type MediaSort = keyof typeof SORTS;

export const load = async ({ url, locals }) => {
  if (!(await locals.security.hasPermission('read', 'files'))) {
    throw error(403, 'Access denied: You do not have permission to view files');
  }

  const params = url.searchParams;
  const page = Math.max(1, parseInt(params.get('page') || '1'));
  const pageSize = Math.max(1, Math.min(100, parseInt(params.get('pageSize') || '48')));
  const search = params.get('search')?.trim() || '';
  const type = (params.get('type') ?? '') as keyof typeof TYPES | '';
  const fix = params.get('fix') ?? '';
  const sort =
    (params.get('sort') as MediaSort) in SORTS ? (params.get('sort') as MediaSort) : 'newest';
  const tagNames = (params.get('tags') ?? '')
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);

  try {
    const conditions = [liveOnly(filesTable)];
    if (type in TYPES) conditions.push(TYPES[type as keyof typeof TYPES]);
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          like(filesTable.name, pattern),
          like(filesTable.title, pattern),
          like(filesTable.alt, pattern)
        )!
      );
    }
    if (tagNames.length) {
      const ids = await TagService.findEntitiesByTags('file', tagNames, false);
      conditions.push(ids.length ? inArray(filesTable.id, ids) : sql`1 = 0`);
    }
    if (fix === 'alt') conditions.push(noAlt!);
    if (fix === 'large') conditions.push(gt(filesTable.size, LARGE));
    if (fix === 'unused') {
      const live = await db
        .select({ id: filesTable.id })
        .from(filesTable)
        .where(liveOnly(filesTable));
      const used = await usedFileIds(live.map((row: { id: string }) => row.id));
      if (used.size) conditions.push(notInArray(filesTable.id, [...used]));
    }
    const where = and(...conditions);

    const [[{ total }], rows, [counts], tagCounts] = await Promise.all([
      db.select({ total: count() }).from(filesTable).where(where),
      db
        .select({ file: filesTable, authorName: users.name })
        .from(filesTable)
        .leftJoin(users, eq(users.id, filesTable.author))
        .where(where)
        .orderBy(SORTS[sort], desc(filesTable.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      // The library as a whole, for the filters
      db
        .select({
          all: count(),
          image: sql<number>`sum(case when ${isImage} then 1 else 0 end)`,
          video: sql<number>`sum(case when ${isVideo} then 1 else 0 end)`,
          noAlt: sql<number>`sum(case when ${noAlt} then 1 else 0 end)`,
          large: sql<number>`sum(case when ${filesTable.size} > ${LARGE} then 1 else 0 end)`,
          bytes: sql<number>`coalesce(sum(${filesTable.size}), 0)`
        })
        .from(filesTable)
        .where(liveOnly(filesTable)),
      db
        .select({ name: tags.name, total: count() })
        .from(taggables)
        .innerJoin(tags, eq(tags.id, taggables.tag_id))
        .innerJoin(filesTable, eq(filesTable.id, taggables.taggable_id))
        .where(and(eq(taggables.taggable_type, 'file'), liveOnly(filesTable)))
        .groupBy(tags.name)
        .orderBy(desc(count()), asc(tags.name))
    ]);

    const storage = await StorageProviderFactory.getProvider();
    const files = await Promise.all(
      rows.map(async ({ file, authorName }: { file: any; authorName: string | null }) => ({
        ...file,
        url: file.url || (await storage.getPublicUrl(file.path)),
        tags: await TagService.getTagsForEntity('file', file.id),
        authorName
      }))
    );

    const all = Number(counts?.all ?? 0);
    const image = Number(counts?.image ?? 0);
    const video = Number(counts?.video ?? 0);
    const totalItems = Number(total);
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

    return {
      files,
      pagination: {
        page,
        pageSize,
        totalItems,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1
      } as Pagination,
      counts: {
        all,
        image,
        video,
        document: all - image - video,
        noAlt: Number(counts?.noAlt ?? 0),
        large: Number(counts?.large ?? 0),
        bytes: Number(counts?.bytes ?? 0)
      },
      tags: tagCounts.map((tag: { name: string; total: number }) => ({
        name: tag.name,
        count: Number(tag.total)
      })),
      filters: { search, type, fix, sort, tags: tagNames }
    };
  } catch (err) {
    log.error('Error loading media files', {}, err as Error);
    throw error(500, 'Failed to load media files');
  }
};
