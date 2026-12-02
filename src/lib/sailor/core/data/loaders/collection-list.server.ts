// Collection-list loader for the admin list page.
//
// Reads paginated items for a collection (localized + non-localized). For
// localized collections, JOINs the `_locales` table at the project's default
// locale so editable fields (title, slug, status, sort, parent_id) come
// through. Per-locale switching in the list itself is a polish step.
//
// Returns a flat row shape the existing Svelte components (TableView,
// RepeatableNestedView, etc.) consume without changes.

import { db } from '../../db/index.server';
import { eq, desc, asc, count, and, or, sql, inArray } from 'drizzle-orm';
import * as schema from '$sailor/generated/schema';
import { fieldConfigurations } from '$sailor/generated/fields';
import { getContentSettings } from '../../settings/i18n';
import { liveOnly } from '../../db/soft-delete';
import type { Pagination } from '../../types';
import { log } from '../../utils/logger';
import { loadReverseRelationsForOwners } from '../../../utils/data/loaders/reverse-loader';
import { loadJunctionValuesForOwners } from './junction-values.server';
import {
  resolveRelationFilter,
  resolveRelationTables
} from '../../../utils/data/loaders/relation-filter';
import { getAllDescendantItems } from '../../../utils/data/collections';
import { fieldsOf } from '../../content/definitions';

/**
 * Attach many-to-many values for any field the template marks `showInTable`.
 *
 * Only those fields — a list view has no use for relations it will not render,
 * and each one costs two queries. Bulk-loaded per field rather than per row, so
 * the cost is independent of page size.
 */
/**
 * Owning-row ids for a relation filter, or `null` when no filter is active.
 *
 * Returns an empty array rather than `null` when the filter resolves to
 * nothing — the caller has to tell "no filter" apart from "filter matched
 * nothing", or an unmatched filter would silently show everything.
 */
async function resolveListRelationFilter(
  slug: string,
  options: LoadCollectionListOptions
): Promise<string[] | null> {
  if (!options.relationField || !options.relationValue) return null;
  try {
    const resolved = await resolveRelationFilter({
      ownerType: 'collection',
      ownerSlug: slug,
      relationField: options.relationField,
      targetValues: options.relationValue,
      recursive: options.relationRecursive ?? false,
      // The admin lists drafts, so the descendant walk has to see them too —
      // otherwise filtering by a draft category resolves to nothing.
      resolveDescendants: (parentSlug, targetType, targetKind) =>
        getAllDescendantItems(parentSlug, targetType, targetKind, 'all')
    });
    return resolved.ownerIds;
  } catch (err) {
    log.warn(`Relation filter on '${slug}.${options.relationField}' failed`, { error: err });
    return [];
  }
}

/**
 * The `ORDER BY` for a requested sort, or a fallback when the column does not
 * exist.
 *
 * `sortBy` arrives from a query parameter, so it can name anything — a
 * `showInTable` relation, or a typo. Passing a missing column straight into
 * `asc()` builds an `ORDER BY` with a null chunk that fails at execution, which
 * surfaced as a 500 on the collection list for any bad `?sortBy=`.
 *
 * Candidate tables are tried in order: a localized collection prefers its
 * `_locales` row and falls back to main for identity-only columns like
 * `created_at`.
 */
function resolveOrderBy(
  sortBy: string,
  sortOrder: 'asc' | 'desc',
  fallbackColumn: any,
  ...candidates: any[]
) {
  // `Object.hasOwn`, not a truthiness check: `sortBy` comes from a query
  // parameter, and every object inherits `constructor`, `toString` and friends.
  // A truthy lookup on those returns a function, which then reaches `asc()` and
  // fails at execution — the same 500 this guard exists to prevent.
  const column = candidates
    .map((table) => (table && Object.hasOwn(table, sortBy) ? table[sortBy] : undefined))
    .find(Boolean);
  if (!column) return desc(fallbackColumn);
  return sortOrder === 'asc' ? asc(column) : desc(column);
}

/**
 * `ORDER BY` for a many-to-many column shown via `showInTable`, or `null` when
 * `sortBy` is not one.
 *
 * A relation is not a column on the row, so it sorts through a correlated
 * subquery — the same shape `getCollections({ orderBy: 'relation' })` uses, so
 * ordering stays in SQL and survives pagination.
 *
 * `MIN(title)` because an item can have several targets and `ORDER BY` needs
 * one value: a product in two categories sorts by the alphabetically first,
 * which is arbitrary but stable. Rows with no relation sort last in both
 * directions — SQLite would otherwise put them first ascending, so sorting by
 * category would open with every uncategorised product.
 *
 * `ownerIdColumn` rather than the table, because the two list paths key the
 * junction differently: the main row for a plain collection, the `_locales` row
 * for a localized one. Passing the wrong one matches nothing and sorts every
 * row as if it had no relation.
 */
function resolveRelationOrderBy(
  slug: string,
  fields: Record<string, any> | undefined,
  sortBy: string,
  sortOrder: 'asc' | 'desc',
  ownerIdColumn: any
) {
  const tables = resolveRelationTables('collection', slug, sortBy, fields);
  if (!tables) return null;

  // A localized target keeps `title` on its `_locales` row — `db:update` drops
  // the shadowed column from main — so sorting against `target.title` would be
  // "no such column". Soft-deleted targets are excluded for the same reason the
  // reader excludes them: an edge to a trashed row is not a value to sort by.
  const localesTable = (schema as any)[`${tables.targetTable}_locales`];
  const defaultLocale = localesTable ? getContentSettings().defaultLocale : null;
  const fkColumn = tables.targetTable.replace(/^(collection|global)_/, '') + '_id';

  const titleExpr =
    localesTable && defaultLocale
      ? sql`(
          SELECT MIN(loc.title)
          FROM ${sql.identifier(`${tables.targetTable}_locales`)} AS loc
          WHERE loc.${sql.identifier(fkColumn)} = target.id AND loc.locale = ${defaultLocale}
        )`
      : sql`target.title`;

  const value = sql`(
    SELECT MIN(${titleExpr})
    FROM ${sql.identifier(tables.junctionTable)} AS junction
    JOIN ${sql.identifier(tables.targetTable)} AS target ON target.id = junction.target_id
    WHERE junction.${sql.identifier(tables.ownerKey)} = ${ownerIdColumn}
      AND target.deleted_at IS NULL
  )`;

  return [sql`${value} IS NULL`, sortOrder === 'asc' ? asc(value) : desc(value)];
}

/**
 * `ownerIdKey` is which id on each item the junction's owner column holds. For a
 * localized collection that is the `_locales` row, not the main row — the same
 * thing `resolveRelationFilter` returns and the item persister writes. Reading
 * these with the main row id matched nothing, so every `showInTable`
 * many-to-many column came back empty for localized collections.
 */
async function attachTableRelations(
  slug: string,
  fields: Record<string, any>,
  items: any[],
  ownerIdKey: string = 'id'
): Promise<void> {
  if (items.length === 0) return;

  const relationFields = Object.entries(fields).filter(
    ([, def]: [string, any]) =>
      def?.showInTable === true &&
      def?.type === 'relation' &&
      def?.relation?.type === 'many-to-many'
  );
  if (relationFields.length === 0) return;

  const ownerIds = items.map((item: any) => item[ownerIdKey]).filter(Boolean);

  for (const [fieldName, def] of relationFields) {
    const byOwner = await loadJunctionValuesForOwners(
      slug,
      'collection_id',
      ownerIds,
      fieldName,
      def
    );
    for (const item of items) {
      item[fieldName] = byOwner.get(item[ownerIdKey]) ?? [];
    }
  }
}

export interface LoadCollectionListOptions {
  slug: string;
  page?: number;
  pageSize?: number;
  searchQuery?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  /**
   * Filter by a many-to-many relation — the list equivalent of
   * `getCollections({ whereRelated })`. `relationValue` is the target's slug.
   * Both are needed; either alone is ignored.
   */
  relationField?: string;
  relationValue?: string;
  /** Also match items related to any descendant of `relationValue`. */
  relationRecursive?: boolean;
  /** Only items with this status. Like a search, it lists them flat, without their tree. */
  status?: string;
  /** Only items still missing a content language, listed flat. Localized collections only. */
  untranslated?: boolean;
  /** List a nesting collection flat, without its tree. */
  flat?: boolean;
}

export interface LoadCollectionListResult {
  collectionType: {
    id: string;
    name: { singular: string; plural: string };
    slug: string;
    description: string | undefined;
    fields: Record<string, any>;
    options: Record<string, any>;
    created_at: Date;
    updated_at: Date;
  };
  items: any[];
  pagination: Pagination;
  /** How many items have each status, with the search and filters applied but not the status. */
  statusCounts: Record<string, number>;
  /** The content languages, for a localized collection; each item then lists its `locales`. */
  locales: string[];
  /** How many items are still missing a content language, with the search and filters applied. */
  untranslatedCount: number;
}

/** Count items per status, for the list's status views. */
async function countByStatus(
  statusColumn: any,
  from: () => any,
  conditions: any[]
): Promise<Record<string, number>> {
  if (!statusColumn) return {};
  const rows = await from()
    .where(and(...conditions))
    .groupBy(statusColumn);
  return Object.fromEntries(
    rows.map((row: any) => [String(row.status ?? ''), Number(row.total || 0)])
  );
}

/**
 * Items of a localized collection that have fewer language rows than the project has
 * languages, for its "not translated" view and the dashboard.
 */
export function missingLanguageSql(slug: string, idColumn: unknown) {
  const { locales = [], defaultLocale } = getContentSettings();
  const total = locales.length || (defaultLocale ? 1 : 0);
  return sql`(
    SELECT count(*) FROM ${sql.identifier(`collection_${slug}_locales`)} AS lc
    WHERE lc.${sql.identifier(`${slug}_id`)} = ${idColumn}
  ) < ${total}`;
}

export async function loadCollectionList(
  opts: LoadCollectionListOptions
): Promise<LoadCollectionListResult> {
  const { slug } = opts;

  // Get the collection type
  const collectionTypeRow = await db.query.collectionTypes.findFirst({
    where: eq(schema.collectionTypes.slug, slug)
  });

  if (!collectionTypeRow) {
    const err = new Error('Collection not found') as Error & { notFound?: boolean };
    err.notFound = true;
    throw err;
  }

  const options = JSON.parse(collectionTypeRow.options || '{}');
  const collectionType = {
    id: collectionTypeRow.id,
    name: {
      singular: collectionTypeRow.name_singular,
      plural: collectionTypeRow.name_plural
    },
    slug: collectionTypeRow.slug,
    // Convert null → undefined to match the optional shape consumed by Svelte
    // components (Header expects `string | undefined`, not `string | null`).
    description: collectionTypeRow.description ?? undefined,
    fields: fieldsOf('collection', collectionTypeRow.slug),
    options,
    created_at: collectionTypeRow.created_at,
    updated_at: collectionTypeRow.updated_at
  };

  // Resolved options with defaults that mirror the original route logic.
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.max(1, Math.min(100, opts.pageSize ?? 20));
  const searchQuery = opts.searchQuery?.trim() ?? '';
  const status = opts.status?.trim() || '';
  const untranslated = !!opts.untranslated;
  const nested = !!options.nestable && !opts.flat && !searchQuery && !status && !untranslated;
  const sortBy = opts.sortBy ?? (options.sortable ? 'sort' : 'updated_at');
  const sortOrder = opts.sortOrder ?? (options.sortable && !opts.sortBy ? 'asc' : 'desc');

  const collectionTable = schema[`collection_${slug}` as keyof typeof schema];
  if (!collectionTable) {
    const err = new Error(`Collection table for '${slug}' not found`) as Error & {
      notFound?: boolean;
    };
    err.notFound = true;
    throw err;
  }

  const isLocalized = (fieldConfigurations as any).collections?.[slug]?.localized === true;

  if (isLocalized) {
    return await loadLocalizedList({
      slug,
      collectionType,
      collectionTable,
      options,
      // The relation filter reads `relationField` / `relationValue` off the
      // caller's options, which is a different object from the parsed
      // collection-type `options` above.
      opts,
      page,
      pageSize,
      searchQuery,
      sortBy,
      sortOrder,
      status,
      untranslated,
      nested
    });
  }

  // ── Non-localized path ────────────────────────────────────────────────
  const whereConditions: any[] = [liveOnly(collectionTable)];

  const relationMatches = await resolveListRelationFilter(slug, opts);
  if (relationMatches) {
    whereConditions.push(
      relationMatches.length > 0
        ? inArray((collectionTable as any).id, relationMatches)
        : sql`1 = 0`
    );
  }

  if (searchQuery) {
    whereConditions.push(
      or(
        sql`lower(${(collectionTable as any).title}) like lower(${`%${searchQuery}%`})`,
        sql`lower(${(collectionTable as any).slug}) like lower(${`%${searchQuery}%`})`
      )
    );
  }

  const statusColumn = (collectionTable as any).status;
  const statusCounts = await countByStatus(
    statusColumn,
    () => db.select({ status: statusColumn, total: count() }).from(collectionTable),
    whereConditions
  );
  if (status && statusColumn) whereConditions.push(eq(statusColumn, status));

  // For nestable collections, only paginate top-level items (parent_id is
  // null, empty string, or invalid values like '[]'). When searching or
  // narrowing by status, we want every match regardless of hierarchy.
  if (nested) {
    whereConditions.push(
      or(
        sql`${(collectionTable as any).parent_id} IS NULL`,
        sql`${(collectionTable as any).parent_id} = ''`,
        sql`${(collectionTable as any).parent_id} = '[]'`
      )
    );
  }

  const whereClause = whereConditions.length > 0 ? and(...whereConditions) : undefined;

  const selectShape = {
    id: (collectionTable as any).id,
    title: (collectionTable as any).title,
    slug: (collectionTable as any).slug,
    status: (collectionTable as any).status,
    updated_at: (collectionTable as any).updated_at,
    created_at: (collectionTable as any).created_at,
    sort: (collectionTable as any).sort,
    parent_id: (collectionTable as any).parent_id,
    author: (collectionTable as any).author,
    author_name: schema.users.name,
    author_email: schema.users.email
  };

  const baseQuery = () =>
    db
      .select(selectShape)
      .from(collectionTable)
      .leftJoin(schema.users, eq((collectionTable as any).author, schema.users.id));

  let items: any[];
  let totalItems: number;
  let totalPages: number;
  let validPage: number;

  if (nested) {
    // Paginate top-level items, then fetch all descendants for those items
    // (recursive, breadth-first).
    const [countResult, topLevelResult] = await Promise.all([
      db.select({ total: count() }).from(collectionTable).where(whereClause),
      baseQuery()
        .where(whereClause)
        .orderBy(
          ...(resolveRelationOrderBy(
            slug,
            collectionType.fields,
            sortBy,
            sortOrder as 'asc' | 'desc',
            (collectionTable as any).id
          ) ?? [
            resolveOrderBy(
              sortBy,
              sortOrder as 'asc' | 'desc',
              (collectionTable as any).created_at,
              collectionTable
            )
          ])
        )
        .limit(pageSize)
        .offset((page - 1) * pageSize)
    ]);

    totalItems = Number(countResult[0]?.total || 0);
    totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    validPage = totalPages > 0 ? Math.min(page, totalPages) : 1;

    if (topLevelResult.length > 0) {
      const topLevelIds = topLevelResult.map((item: any) => item.id);
      const allDescendants: any[] = [];
      let currentLevelIds = [...topLevelIds];

      while (currentLevelIds.length > 0) {
        const childrenResult = await baseQuery()
          .where(
            and(
              liveOnly(collectionTable),
              inArray((collectionTable as any).parent_id, currentLevelIds)
            )
          )
          .orderBy(asc((collectionTable as any).sort));

        if (childrenResult.length === 0) break;

        allDescendants.push(...childrenResult);
        currentLevelIds = childrenResult.map((item: any) => item.id);
      }

      items = [...topLevelResult, ...allDescendants];
    } else {
      items = topLevelResult;
    }
  } else {
    // Flat pagination for non-nestable collections (or nestable + search).
    const [countResult, result] = await Promise.all([
      db.select({ total: count() }).from(collectionTable).where(whereClause),
      baseQuery()
        .where(whereClause)
        .orderBy(
          ...(resolveRelationOrderBy(
            slug,
            collectionType.fields,
            sortBy,
            sortOrder as 'asc' | 'desc',
            (collectionTable as any).id
          ) ?? [
            resolveOrderBy(
              sortBy,
              sortOrder as 'asc' | 'desc',
              (collectionTable as any).created_at,
              collectionTable
            )
          ])
        )
        .limit(pageSize)
        .offset((page - 1) * pageSize)
    ]);

    totalItems = Number(countResult[0]?.total || 0);
    totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    validPage = totalPages > 0 ? Math.min(page, totalPages) : 1;
    items = result;
  }

  await attachTableRelations(slug, collectionType.fields ?? {}, items);
  await loadReverseRelationsForOwners(items, collectionType.fields ?? {}, 'all');

  return {
    collectionType,
    items,
    statusCounts,
    locales: [],
    untranslatedCount: 0,
    pagination: {
      page: validPage,
      pageSize,
      totalItems,
      totalPages,
      hasNextPage: validPage < totalPages,
      hasPreviousPage: validPage > 1
    } as Pagination
  };
}

/**
 * Localized variant: JOINs `<slug>_locales` at the project's default locale.
 * `id` + `author` + `created_at` come from main; everything else comes from
 * locales (title, slug, status, sort, parent_id, updated_at). Returns the
 * same flat row shape so the Svelte components stay unchanged.
 *
 * v1 limitation: only the default locale's row is shown per item.
 */
async function loadLocalizedList({
  slug,
  collectionType,
  collectionTable,
  options,
  opts,
  page,
  pageSize,
  searchQuery,
  sortBy,
  sortOrder,
  status,
  untranslated,
  nested
}: {
  slug: string;
  collectionType: LoadCollectionListResult['collectionType'];
  collectionTable: any;
  options: any;
  opts: LoadCollectionListOptions;
  page: number;
  pageSize: number;
  searchQuery: string;
  sortBy: string;
  sortOrder: string;
  status: string;
  untranslated: boolean;
  nested: boolean;
}): Promise<LoadCollectionListResult> {
  const localesTable = schema[`collection_${slug}_locales` as keyof typeof schema] as any;
  if (!localesTable) {
    throw new Error(
      `Localized collection '${slug}' missing locales table — run 'npx sailor db:update'`
    );
  }

  const { defaultLocale } = getContentSettings();
  if (!defaultLocale) {
    throw new Error(
      `Localized collection '${slug}' needs content.i18n.default set in templates/settings.ts`
    );
  }

  const fkField = `${slug}_id`;

  // WHERE: soft-delete on main, locale match on locales. Search and
  // parent-null filter both target locales (slug/title/parent_id live there).
  const localizedRelationMatches = await resolveListRelationFilter(slug, opts);

  const whereConditions: any[] = [
    liveOnly(collectionTable),
    eq(localesTable.locale, defaultLocale)
  ];

  // The junction's owner column holds the `_locales` row id for a localized
  // collection, which is what `resolveRelationFilter` returns, so this filters
  // against `_locales.id` rather than the main row.
  if (localizedRelationMatches) {
    whereConditions.push(
      localizedRelationMatches.length > 0
        ? inArray(localesTable.id, localizedRelationMatches)
        : sql`1 = 0`
    );
  }

  if (searchQuery) {
    whereConditions.push(
      or(
        sql`lower(${localesTable.title}) like lower(${`%${searchQuery}%`})`,
        sql`lower(${localesTable.slug}) like lower(${`%${searchQuery}%`})`
      )
    );
  }

  const statusCounts = await countByStatus(
    localesTable.status,
    () =>
      db
        .select({ status: localesTable.status, total: count() })
        .from(collectionTable)
        .innerJoin(localesTable, eq(localesTable[fkField], (collectionTable as any).id)),
    whereConditions
  );
  const locales = getContentSettings().locales ?? [defaultLocale];
  const missingLanguage = missingLanguageSql(slug, (collectionTable as any).id);
  const [untranslatedRow] = await db
    .select({ total: count() })
    .from(collectionTable)
    .innerJoin(localesTable, eq(localesTable[fkField], (collectionTable as any).id))
    .where(and(...whereConditions, missingLanguage));
  const untranslatedCount = Number(untranslatedRow?.total || 0);

  if (status && localesTable.status) whereConditions.push(eq(localesTable.status, status));
  if (untranslated) whereConditions.push(missingLanguage);

  if (nested) {
    whereConditions.push(
      or(
        sql`${localesTable.parent_id} IS NULL`,
        sql`${localesTable.parent_id} = ''`,
        sql`${localesTable.parent_id} = '[]'`
      )
    );
  }

  const whereClause = and(...whereConditions);

  // Sort column: prefer `_locales` (canonical for localized columns), fall
  // back to main for identity-only columns like `created_at`. Inverted from
  // "main first" because doctor --fix drops shadowed main columns — Drizzle's
  // schema view still lists them, so the old "main first" lookup resolved to
  // a column that no longer exists in the DB.
  const orderBy = resolveRelationOrderBy(
    slug,
    collectionType.fields,
    sortBy,
    sortOrder as 'asc' | 'desc',
    localesTable.id
  ) ?? [
    resolveOrderBy(
      sortBy,
      sortOrder as 'asc' | 'desc',
      (collectionTable as any).created_at,
      localesTable,
      collectionTable
    )
  ];

  const selectShape = {
    id: (collectionTable as any).id,
    // The junction's owner column for a localized collection, needed to attach
    // many-to-many table columns. Not the row identity — that stays `id`.
    locale_id: localesTable.id,
    title: localesTable.title,
    slug: localesTable.slug,
    status: localesTable.status,
    updated_at: localesTable.updated_at,
    created_at: (collectionTable as any).created_at,
    sort: localesTable.sort,
    parent_id: localesTable.parent_id,
    author: (collectionTable as any).author,
    author_name: schema.users.name,
    author_email: schema.users.email
  };

  const baseQuery = () =>
    db
      .select(selectShape)
      .from(collectionTable)
      .innerJoin(localesTable, eq(localesTable[fkField], (collectionTable as any).id))
      .leftJoin(schema.users, eq((collectionTable as any).author, schema.users.id));

  let items: any[];
  let totalItems: number;
  let totalPages: number;
  let validPage: number;

  if (nested) {
    const [countResult, topLevelResult] = await Promise.all([
      db
        .select({ total: count() })
        .from(collectionTable)
        .innerJoin(localesTable, eq(localesTable[fkField], (collectionTable as any).id))
        .where(whereClause),
      baseQuery()
        .where(whereClause)
        .orderBy(...orderBy)
        .limit(pageSize)
        .offset((page - 1) * pageSize)
    ]);

    totalItems = Number(countResult[0]?.total || 0);
    totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    validPage = totalPages > 0 ? Math.min(page, totalPages) : 1;

    if (topLevelResult.length > 0) {
      const topLevelIds = topLevelResult.map((item: any) => item.id);
      const allDescendants: any[] = [];
      let currentLevelIds = [...topLevelIds];

      while (currentLevelIds.length > 0) {
        const childrenResult = await baseQuery()
          .where(
            and(
              liveOnly(collectionTable),
              eq(localesTable.locale, defaultLocale),
              inArray(localesTable.parent_id, currentLevelIds)
            )
          )
          .orderBy(asc(localesTable.sort));

        if (childrenResult.length === 0) break;

        allDescendants.push(...childrenResult);
        currentLevelIds = childrenResult.map((item: any) => item.id);
      }

      items = [...topLevelResult, ...allDescendants];
    } else {
      items = topLevelResult;
    }
  } else {
    const [countResult, result] = await Promise.all([
      db
        .select({ total: count() })
        .from(collectionTable)
        .innerJoin(localesTable, eq(localesTable[fkField], (collectionTable as any).id))
        .where(whereClause),
      baseQuery()
        .where(whereClause)
        .orderBy(...orderBy)
        .limit(pageSize)
        .offset((page - 1) * pageSize)
    ]);

    totalItems = Number(countResult[0]?.total || 0);
    totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    validPage = totalPages > 0 ? Math.min(page, totalPages) : 1;
    items = result;
  }

  await attachTableRelations(slug, collectionType.fields ?? {}, items, 'locale_id');
  await loadReverseRelationsForOwners(items, collectionType.fields ?? {}, 'all');

  // The languages each item has, for the list's language column
  if (items.length) {
    const rows = await db
      .select({ id: localesTable[fkField], locale: localesTable.locale })
      .from(localesTable)
      .where(
        inArray(
          localesTable[fkField],
          items.map((item: any) => item.id)
        )
      );
    const byItem = new Map<string, string[]>();
    for (const row of rows) byItem.set(row.id, [...(byItem.get(row.id) ?? []), row.locale]);
    for (const item of items) item.locales = byItem.get(item.id) ?? [];
  }

  return {
    collectionType,
    items,
    statusCounts,
    locales,
    untranslatedCount,
    pagination: {
      page: validPage,
      pageSize,
      totalItems,
      totalPages,
      hasNextPage: validPage < totalPages,
      hasPreviousPage: validPage > 1
    } as Pagination
  };
}
