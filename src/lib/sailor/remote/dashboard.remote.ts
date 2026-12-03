// SvelteKit remote functions for dashboard data
import { query, getRequestEvent } from '$app/server';
import { db } from 'sailorcms/core/db/index.server';
import * as schema from '$sailor/generated/schema';
import { and, asc, count, desc, eq, isNull, like, or, sql, type SQL } from 'drizzle-orm';
import { SystemSettingsService } from 'sailorcms/core/services/settings.server';
import { getDashboardActivityLink } from 'sailorcms/core/utils/routing';
import { getContentSettings } from 'sailorcms/core/settings/i18n';
import { missingLanguageSql } from 'sailorcms/core/data/loaders/collection-list.server';
import { entityLabelJoin } from 'sailorcms/utils/data/entity-label.server';

/** A collection item or global as the dashboard lists it. */
export interface DashboardItem {
  id: string;
  title: string;
  status: string | null;
  /** The collection or global it belongs to, e.g. "Posts". */
  typeLabel: string;
  href: string;
  /** True when it was created and not edited since. */
  created: boolean;
  updatedAt: Date;
  user: { id: string | null; name: string | null; image: string | null };
}

export interface DashboardFile {
  id: string;
  name: string;
  mime_type: string;
  size: number;
  path: string;
  url: string;
  alt: string | null;
  title: string | null;
  description: string | null;
  original_url: string | null;
  edits: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface DashboardData {
  me: { id: string; name: string } | null;
  siteInfo: { name?: string; url?: string; description?: string };
  /** Your drafts, newest first. */
  myDrafts: DashboardItem[];
  /** What you edited last, newest first. */
  myRecent: DashboardItem[];
  /** Recent changes by everyone, newest first. */
  activity: DashboardItem[];
  /** Each collection with its item and draft counts. */
  content: ({ slug: string; label: string; icon: string | null; href: string } & ItemCounts)[];
  files: { total: number; missingAlt: number; recent: DashboardFile[] };
}

/** Timestamps read through COALESCE come back as raw seconds; normalise both shapes. */
function toDate(value: Date | number | string | null | undefined): Date {
  if (value instanceof Date) return value;
  if (typeof value === 'number') return new Date(value < 1e11 ? value * 1000 : value);
  return value ? new Date(value) : new Date(0);
}

type EntityType = { slug: string; label: string; flat?: boolean; kind: 'collection' | 'global' };

/**
 * Recently touched, not deleted rows of one collection or global, with the effective title
 * and the user who last changed it. Localized entities read title and timestamps from the
 * default-locale row (see `entityLabelJoin`).
 */
async function readItems(
  type: EntityType,
  opts: { limit: number; userId?: string; status?: string }
): Promise<DashboardItem[]> {
  const j = entityLabelJoin(type.kind, type.slug);
  if (!j.table) return [];
  const t = j.table;
  const modifierId = sql<string | null>`COALESCE(${j.last_modified_by}, ${t.author ?? sql`NULL`})`;

  const where: (SQL | undefined)[] = [t.deleted_at ? isNull(t.deleted_at) : undefined];
  if (opts.userId) where.push(sql`${modifierId} = ${opts.userId}`);
  if (opts.status) where.push(j.isLocalized || t.status ? eq(j.status, opts.status) : sql`0`);

  let q = db
    .select({
      id: t.id,
      title: j.title,
      status: j.status,
      created_at: t.created_at,
      updated_at: j.updated_at,
      user_id: modifierId,
      user_name: schema.users.name,
      user_image: schema.users.image
    })
    .from(t)
    .$dynamic();
  if (j.localesTable && j.joinCondition) q = q.leftJoin(j.localesTable, j.joinCondition);

  const rows = (await q
    .leftJoin(schema.users, sql`${schema.users.id} = ${modifierId}`)
    .where(and(...where))
    .orderBy(desc(j.updated_at))
    .limit(opts.limit)) as any[];

  return rows.map((row) => {
    const created = toDate(row.created_at);
    const updated = toDate(row.updated_at ?? row.created_at);
    return {
      id: row.id,
      title: type.flat ? type.label : row.title || 'Untitled',
      status: row.status ?? null,
      typeLabel: type.label,
      href: getDashboardActivityLink(
        type.kind,
        { slug: type.slug, data_type: type.flat ? 'flat' : 'repeatable' },
        row.id
      ),
      created: created.getTime() === updated.getTime(),
      updatedAt: updated,
      user: { id: row.user_id ?? null, name: row.user_name ?? null, image: row.user_image ?? null }
    };
  });
}

type ItemCounts = { total: number; drafts: number; untranslated: number };

/**
 * Item and draft counts for one collection, not counting deleted items, and how many
 * aren't in every language yet when it's translated.
 */
async function countItems(slug: string): Promise<ItemCounts> {
  const j = entityLabelJoin('collection', slug);
  const t = j.table;
  if (!t) return { total: 0, drafts: 0, untranslated: 0 };
  let q = db
    .select({
      total: count(),
      drafts: sql<number>`SUM(CASE WHEN ${j.status} = 'draft' THEN 1 ELSE 0 END)`
    })
    .from(t)
    .$dynamic();
  if (j.localesTable && j.joinCondition) q = q.leftJoin(j.localesTable, j.joinCondition);
  const [row] = await q.where(t.deleted_at ? isNull(t.deleted_at) : undefined);
  let untranslated = 0;
  if (
    (schema as any)[`collection_${slug}_locales`] &&
    (getContentSettings().locales?.length ?? 0) > 1
  ) {
    const [missing] = await db
      .select({ total: count() })
      .from(t)
      .where(and(t.deleted_at ? isNull(t.deleted_at) : undefined, missingLanguageSql(slug, t.id)));
    untranslated = Number(missing?.total ?? 0);
  }
  return { total: Number(row?.total ?? 0), drafts: Number(row?.drafts ?? 0), untranslated };
}

const newestFirst = (a: DashboardItem, b: DashboardItem) =>
  b.updatedAt.getTime() - a.updatedAt.getTime();

/**
 * Everything the dashboard shows: what needs you, where you left off, recent changes,
 * content counts and recent uploads.
 */
export const getDashboardData = query(async (): Promise<DashboardData> => {
  const { locals } = getRequestEvent();
  const me = locals.user ? { id: locals.user.id, name: locals.user.name ?? '' } : null;

  const [canReadContent, canViewFiles, collections, globals, siteSettings] = await Promise.all([
    locals.security.hasPermission('read', 'content'),
    locals.security.hasPermission('read', 'files'),
    db
      .select({
        slug: schema.collectionTypes.slug,
        name_plural: schema.collectionTypes.name_plural,
        icon: schema.collectionTypes.icon
      })
      .from(schema.collectionTypes)
      .orderBy(asc(schema.collectionTypes.sort), asc(schema.collectionTypes.slug)),
    db
      .select({
        slug: schema.globalTypes.slug,
        name_singular: schema.globalTypes.name_singular,
        name_plural: schema.globalTypes.name_plural,
        data_type: schema.globalTypes.data_type
      })
      .from(schema.globalTypes),
    Promise.all([
      SystemSettingsService.getSetting('site.name'),
      SystemSettingsService.getSetting('site.url'),
      SystemSettingsService.getSetting('site.description')
    ])
  ]);

  const types: EntityType[] = canReadContent
    ? [
        ...collections.map((c: any) => ({
          kind: 'collection' as const,
          slug: c.slug,
          label: c.name_plural
        })),
        ...globals.map((g: any) => ({
          kind: 'global' as const,
          slug: g.slug,
          label: g.data_type === 'flat' ? g.name_singular : g.name_plural,
          flat: g.data_type === 'flat'
        }))
      ]
    : [];

  // Missing tables (a template without a migration yet) shouldn't take the dashboard down
  const safe = <T>(p: Promise<T>, fallback: T) => p.catch(() => fallback);

  // Typed by hand: `db` is untyped (the adapter picks SQLite or Postgres at runtime), and
  // its queries in here would otherwise leave every result untyped. Per type: recent, mine,
  // and my drafts; then counts per collection; then the media queries.
  const none: DashboardItem[] = [];
  const [perType, counts, files]: [
    [DashboardItem[], DashboardItem[], DashboardItem[]][],
    ItemCounts[],
    any
  ] = await Promise.all([
    Promise.all(
      types.map((type) =>
        Promise.all([
          safe(readItems(type, { limit: 5 }), none),
          me ? safe(readItems(type, { limit: 3, userId: me.id }), none) : none,
          me && type.kind === 'collection'
            ? safe(readItems(type, { limit: 5, userId: me.id, status: 'draft' }), none)
            : none
        ])
      )
    ),
    canReadContent
      ? Promise.all(
          collections.map((c: any) =>
            safe(countItems(c.slug), { total: 0, drafts: 0, untranslated: 0 })
          )
        )
      : [],
    canViewFiles
      ? Promise.all([
          db.select({ total: count() }).from(schema.files).where(isNull(schema.files.deleted_at)),
          db
            .select({ total: count() })
            .from(schema.files)
            .where(
              and(
                isNull(schema.files.deleted_at),
                like(schema.files.mime_type, 'image/%'),
                or(isNull(schema.files.alt), eq(schema.files.alt, ''))
              )
            ),
          db
            .select({
              id: schema.files.id,
              name: schema.files.name,
              mime_type: schema.files.mime_type,
              size: schema.files.size,
              path: schema.files.path,
              url: schema.files.url,
              alt: schema.files.alt,
              // The dashboard opens the media edit modal, which writes back every field it holds
              title: schema.files.title,
              description: schema.files.description,
              original_url: schema.files.original_url,
              edits: schema.files.edits,
              created_at: schema.files.created_at,
              updated_at: schema.files.updated_at
            })
            .from(schema.files)
            .where(isNull(schema.files.deleted_at))
            .orderBy(desc(schema.files.created_at))
            .limit(6)
        ])
      : null
  ]);

  const [siteName, siteUrl, siteDescription] = siteSettings;

  return {
    me,
    siteInfo: {
      name: siteName || undefined,
      url: siteUrl || undefined,
      description: siteDescription || undefined
    },
    activity: perType
      .flatMap(([recent]) => recent)
      .sort(newestFirst)
      .slice(0, 8),
    myRecent: perType
      .flatMap(([, mine]) => mine)
      .sort(newestFirst)
      .slice(0, 3),
    myDrafts: perType
      .flatMap(([, , drafts]) => drafts)
      .sort(newestFirst)
      .slice(0, 5),
    content: (canReadContent ? collections : []).map((c: any, i: number) => ({
      slug: c.slug,
      label: c.name_plural,
      icon: c.icon ?? null,
      href: `/sailor/collections/${c.slug}`,
      ...(counts[i] ?? { total: 0, drafts: 0, untranslated: 0 })
    })),
    files: files
      ? {
          total: Number(files[0][0]?.total ?? 0),
          missingAlt: Number(files[1][0]?.total ?? 0),
          recent: (files[2] as any[]).map((f) => ({
            ...f,
            created_at: toDate(f.created_at),
            updated_at: toDate(f.updated_at)
          }))
        }
      : { total: 0, missingAlt: 0, recent: [] }
  };
});
