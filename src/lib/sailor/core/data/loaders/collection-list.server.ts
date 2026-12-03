// Collection-list loader for the admin list page.
//
// Reads paginated items for a collection. A localized collection lists each
// item in the chosen language, or in the default language when it has no
// translation yet (flagged `isFallback`).
//
// Returns a flat row shape the existing Svelte components (TableView,
// RepeatableNestedView, etc.) consume without changes.

import { db } from '../../db/index.server';
import { eq, desc, asc, count, and, or, sql, inArray } from 'drizzle-orm';
import * as schema from '$sailor/generated/schema';
import { getContentSettings } from '../../settings/i18n';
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
import { listSource, translationsOf } from '../../content/rows.server';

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
 * thing `resolveRelationFilter` returns and the save module writes. Reading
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
  /** For localized collections: the language to list in. Defaults to the default locale. */
  locale?: string;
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
  /** The language listed, for a localized collection. */
  currentLocale: string | null;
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

  const source = listSource('collection', slug, {
    locale: opts.locale,
    missing: 'fallback',
    status: 'all'
  });
  if (!source) {
    const err = new Error(`Collection '${slug}' not found`) as Error & { notFound?: boolean };
    err.notFound = true;
    throw err;
  }
  const { main, column } = source;
  const localized = source.localized;

  // The list shows each item in the chosen language, or the default
  // language's version when it has none yet (flagged `isFallback`)
  const conditions: any[] = [...source.where];

  // The junction's owners are translations when localized, as `ownerId` is
  const relationMatches = await resolveListRelationFilter(slug, opts);
  if (relationMatches) {
    conditions.push(
      relationMatches.length > 0 ? inArray(source.ownerId, relationMatches) : sql`1 = 0`
    );
  }

  const titleColumn = column('title');
  const slugColumn = column('slug');
  if (searchQuery && (titleColumn || slugColumn)) {
    conditions.push(
      or(
        ...[titleColumn, slugColumn]
          .filter(Boolean)
          .map((c) => sql`lower(${c}) like lower(${`%${searchQuery}%`})`)
      )
    );
  }

  const statusColumn = column('status');
  const statusCounts = await countByStatus(
    statusColumn,
    () => source.from({ status: statusColumn, total: count() }),
    conditions
  );

  const locales = localized ? (getContentSettings().locales ?? []) : [];
  const missingLanguage = localized ? missingLanguageSql(slug, main.id) : null;
  let untranslatedCount = 0;
  if (missingLanguage) {
    const [row] = await source.from({ total: count() }).where(and(...conditions, missingLanguage));
    untranslatedCount = Number(row?.total || 0);
  }

  if (status && statusColumn) conditions.push(eq(statusColumn, status));
  if (untranslated && missingLanguage) conditions.push(missingLanguage);

  // A nestable collection paginates its top level, then loads the tree under it
  const parentColumn = column('parent_id');
  if (nested && parentColumn) {
    conditions.push(
      or(sql`${parentColumn} IS NULL`, sql`${parentColumn} = ''`, sql`${parentColumn} = '[]'`)
    );
  }
  const where = and(...conditions);

  const selection = {
    id: main.id,
    ownerId: source.ownerId,
    isFallback: source.isFallback,
    title: titleColumn ?? sql`NULL`,
    slug: slugColumn ?? sql`NULL`,
    status: statusColumn ?? sql`NULL`,
    updated_at: column('updated_at') ?? main.created_at,
    created_at: main.created_at,
    sort: column('sort') ?? sql`0`,
    parent_id: parentColumn ?? sql`NULL`,
    author: main.author ?? sql`NULL`,
    author_name: schema.users.name,
    author_email: schema.users.email
  };
  const listQuery = () =>
    source.from(selection).leftJoin(schema.users, eq(main.author ?? sql`NULL`, schema.users.id));

  const sortColumn = Object.hasOwn(selection, sortBy) ? column(sortBy) : null;
  const orderBy = resolveRelationOrderBy(
    slug,
    collectionType.fields,
    sortBy,
    sortOrder as 'asc' | 'desc',
    source.ownerId
  ) ?? [
    sortColumn
      ? sortOrder === 'asc'
        ? asc(sortColumn)
        : desc(sortColumn)
      : desc(column('updated_at') ?? main.created_at)
  ];

  const [countResult, topLevel] = await Promise.all([
    source.from({ total: count() }).where(where),
    listQuery()
      .where(where)
      .orderBy(...orderBy)
      .limit(pageSize)
      .offset((page - 1) * pageSize)
  ]);
  const totalItems = Number(countResult[0]?.total || 0);
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const validPage = Math.min(page, totalPages);

  let items: any[] = topLevel;
  if (nested && parentColumn && topLevel.length > 0) {
    const descendants: any[] = [];
    let level = topLevel.map((item: any) => item.id);
    while (level.length > 0) {
      const children = await listQuery()
        .where(and(...source.where, inArray(parentColumn, level)))
        .orderBy(asc(column('sort') ?? main.id));
      if (children.length === 0) break;
      descendants.push(...children);
      level = children.map((item: any) => item.id);
    }
    items = [...topLevel, ...descendants];
  }

  for (const item of items) {
    item._localeId = localized ? item.ownerId : undefined;
    item.isFallback = Number(item.isFallback) === 1;
  }
  await attachTableRelations(slug, collectionType.fields ?? {}, items, 'ownerId');
  await loadReverseRelationsForOwners(items, collectionType.fields ?? {}, 'all');

  // The languages each item has, for the list's language column
  if (localized && items.length) {
    const translations = await translationsOf(
      'collection',
      slug,
      items.map((item: any) => item.id)
    );
    for (const item of items) {
      item.locales = (translations.get(item.id) ?? []).map((t) => t.locale);
    }
  }

  return {
    collectionType,
    items,
    statusCounts,
    locales,
    currentLocale: source.locale,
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
