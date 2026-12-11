import { db } from 'sailorcms/core/db/index.server';
import { sql, ne, eq, asc, desc, and, count, inArray, type SQL } from 'drizzle-orm';
import { hydrate, listSource, resolveItem } from 'sailorcms/core/content/rows.server';
import { loadChildren } from 'sailorcms/core/content/children.server';
import { globalTypes } from '$sailor/generated/schema';
import * as schema from '$sailor/generated/schema';
import { fieldConfigurations } from '$sailor/generated/fields';
import type { FlatGlobalSlug, GlobalMap, GlobalTypes } from '$sailor/generated/types';
import type { EditRef } from 'sailorcms/core/edit/edit-ref';
import type { BreadcrumbItem, Pagination } from 'sailorcms/core/types';
import { basePathOf, itemPathChain, itemPaths } from 'sailorcms/core/content/item-path.server';
import { TagService } from 'sailorcms/core/services/tag.server';
import { generateUUID } from 'sailorcms/core/utils/common';
import { globalDefinitions } from '$sailor/templates/globals';
import { log } from 'sailorcms/core/utils/logger';
import { type RelationStatus } from 'sailorcms/core/data/loaders/relation-loader';
import { assertAccess, AccessDeniedError } from './access';
import { parseDate, groupItemsByField } from './internal';
import { getContentSettings, buildLocaleHref, getAllDescendantItems } from './collections';
import { resolveRelationFilter } from 'sailorcms/core/data/loaders/relation-filter';
import { fieldsOf } from 'sailorcms/core/content/definitions';
import { attachEditRefs } from 'sailorcms/core/edit/edit-mode.server';

/**
 * True if the consumer marked this global `localized: true` in its template.
 * Mirrors `isLocalizedCollection` in collections.ts.
 */
function isLocalizedGlobal(slug: string): boolean {
  return (fieldConfigurations as any).globals?.[slug]?.localized === true;
}

/**
 * A global item's child data: files, arrays, relations and reverse fields,
 * keyed on its translation when localized. Tags load separately (`withTags`).
 */
async function loadGlobalFields(
  global: any,
  globalSlug: string,
  globalSchema: Record<string, any>,
  loadFullFileObjects: boolean = false,
  status: RelationStatus = 'published'
): Promise<void> {
  await loadChildren('global', globalSlug, global, {
    ownerId: global._localeId ?? global.id,
    mode: 'site',
    fields: globalSchema,
    fullFiles: loadFullFileObjects,
    status,
    tags: false
  });
}

type User = {
  id: string;
  email: string;
  name: string;
  role: string;
  image?: string | null;
};

export interface GlobalWithData {
  id: string;
  slug: string;
  name_singular: string;
  name_plural: string;
  description: string | null;
  created_at: Date;
  updated_at: Date;
  [key: string]: any; // Dynamic fields from the global
}

export interface GlobalsOptions {
  // Single item queries
  itemSlug?: string; // Get specific item by slug
  itemId?: string; // Get specific item by ID

  // Multiple item queries
  parentId?: string; // Get children of this parent
  siblingOf?: string; // Get siblings of this item
  excludeCurrent?: boolean; // For siblings query (default: true)

  // Loading options
  withRelations?: boolean; // Include items relation for relational globals (default: true)
  withTags?: boolean; // Include tags for the global (default: false)
  loadFullFileObjects?: boolean; // Load full file objects vs just IDs (default: false)
  /**
   * Attach `translations: Array<{ locale, slug, status, updated_at }>` to
   * each returned item — one entry per row in `<global>_locales` for that
   * item. Use for language switchers, hreflang generation, sitemaps, and
   * staleness comparison (each translation's `updated_at` against the
   * default locale's tells you whether a sibling may be out of date).
   * Opt-in: costs one extra query per item. Always empty for non-localized
   * globals.
   */
  includeTranslations?: boolean;
  // Content visibility filter applied to repeatable globals (the top-level
  // rows), AND propagated to relation targets (a global field pointing at a
  // collection). Defaults to 'published' so the public site never picks up
  // drafts. Pass 'all' for admin previews. Singleton (`dataType: 'flat'`)
  // globals have no status column and ignore this option.
  status?: RelationStatus;

  // Filtering and ordering
  groupBy?: string;
  orderBy?: string; // Default: 'sort'
  order?: 'asc' | 'desc'; // Default: 'asc'
  limit?: number;
  offset?: number;

  // Pagination URL generation (same shape as getCollections).
  // Populate `pagination` on the result when both `limit` and `baseUrl` are provided.
  baseUrl?: string;
  currentPage?: number;
  /**
   * Sugar over `baseUrl` for localized list routes — pass `'/projects'`
   * and pagination URLs get the locale-correct prefix applied via
   * `urlStrategy`. See `CollectionsOptions.routePattern`. Explicit
   * `baseUrl` always wins; no-op when i18n isn't configured.
   */
  routePattern?: string;

  // Relationship filtering. Traverses the junction the named many-to-many
  // field owns, and keeps only items pointing at one of `value`. Repeatable
  // globals only — singletons have no junction to filter.
  whereRelated?: {
    field: string; // The relation field name (e.g., 'categories')
    value: string | string[]; // Category slug(s) to filter by
    recursive?: boolean; // Also match descendants of `value` (single value only)
  };

  // Security
  user?: User | null; // User context for ACL filtering

  // Localization (only meaningful for globals declared `localized: true`)
  /** BCP-47 locale to fetch; defaults to `content.i18n.default` from settings. */
  locale?: string;
  /** Behavior when the requested locale has no row for an item: `'default'` returns the default-locale row stamped `isFallback: true` + `requestedLocale: <asked-for code>` so consumers can render a banner; `'strict'` returns null/omits. */
  fallback?: 'default' | 'strict';
}

// Return types
export type GlobalsSingleResult<T extends GlobalTypes = GlobalTypes> = T | null;
export type GlobalsMultipleResult<T extends GlobalTypes = GlobalTypes> = {
  items: T[];
  total: number;
  hasMore: boolean;
  grouped?: Record<string, T[]>;
  pagination?: Pagination;
};

/** An entry of a known global as `getGlobals` returns it: the generated type plus what the read adds. */
export type GlobalEntry<S extends keyof GlobalMap> = GlobalMap[S] & {
  /** With `includeTranslations`: the entry's languages. */
  translations?: Array<{ locale: string; slug?: string; status?: string; updated_at?: Date }>;
  /** Set when another language's row stands in for the one asked for. */
  isFallback?: boolean;
  requestedLocale?: string;
  /** With a `basePath`: the entry's URL, without a language prefix. */
  url?: string;
  /** With a `basePath`, on a single entry: its parents, root first. */
  breadcrumbs?: BreadcrumbItem[];
  /** For an editor in edit mode: what `edit()` reads. */
  _edit?: EditRef;
};

/** A repeatable global, the ones listed as `{ items }`. */
export type RepeatableGlobalSlug = Exclude<keyof GlobalMap, FlatGlobalSlug>;

/** A list of entries, as a known repeatable global returns it. */
export type GlobalList<I> = {
  items: I[];
  total: number;
  hasMore: boolean;
  grouped?: Record<string, I[]>;
  pagination?: Pagination;
};

/**
 * Get globals - single function for all global queries
 *
 * @example
 * ```typescript
 * // Multiple items
 * const navItems = await getGlobals('navigation');
 * const children = await getGlobals('navigation', { parentId: 'parent-id' });
 * const siblings = await getGlobals('navigation', { siblingOf: 'item-id' });
 *
 * // Single items
 * const settings = await getGlobals('settings', { itemSlug: 'main' });
 * const item = await getGlobals('navigation', { itemId: 'item-id' });
 *
 * // With options
 * const items = await getGlobals('navigation', {
 *   withTags: true,
 *   orderBy: 'created_at',
 *   order: 'desc',
 *   user: locals.user
 * });
 * ```
 */
// Overloads for a global the project defines, by its slug: a flat global
// returns its one entry, a repeatable one an entry or a list, each in its
// generated type. Any other slug, or an explicit type argument, falls through
// to the generic ones below.
export async function getGlobals<S extends FlatGlobalSlug>(
  globalSlug: S,
  options?: GlobalsOptions
): Promise<GlobalEntry<S> | null>;
export async function getGlobals<S extends RepeatableGlobalSlug>(
  globalSlug: S,
  options: GlobalsOptions & ({ itemSlug: string } | { itemId: string })
): Promise<GlobalEntry<S> | null>;
export async function getGlobals<S extends RepeatableGlobalSlug>(
  globalSlug: S,
  options?: GlobalsOptions
): Promise<GlobalList<GlobalEntry<S>>>;
// Overload: When itemSlug is provided, return single result
export async function getGlobals<T extends GlobalTypes = GlobalTypes>(
  globalSlug: string,
  options: GlobalsOptions & { itemSlug: string }
): Promise<GlobalsSingleResult<T>>;
// Overload: When itemId is provided, return single result
export async function getGlobals<T extends GlobalTypes = GlobalTypes>(
  globalSlug: string,
  options: GlobalsOptions & { itemId: string }
): Promise<GlobalsSingleResult<T>>;
// Overload: Otherwise, return multiple result
export async function getGlobals<T extends GlobalTypes = GlobalTypes>(
  globalSlug: string,
  options?: GlobalsOptions
): Promise<GlobalsMultipleResult<T>>;
// Implementation — public path, access rule enforced.
export async function getGlobals<T extends GlobalTypes = GlobalTypes>(
  globalSlug: string,
  options?: GlobalsOptions
): Promise<GlobalsSingleResult<T> | GlobalsMultipleResult<T>> {
  return _loadGlobalImpl<T>(globalSlug, options, true);
}

/**
 * Sugar over `getGlobals` that pulls `locale` and `user` off `event` —
 * mirror of `getCollectionsFor`. See its docstring for the rationale +
 * dependency-tag behavior. Use in localized route loaders to skip the
 * `const locale = ... ?? getDefaultLocale()` + `dependsOnContentLocale`
 * ceremony.
 *
 * ```ts
 * import { getGlobalsFor } from 'sailorcms/utils/data';
 *
 * export const load = async (event) => {
 *   const menu = await getGlobalsFor(event, 'menus', { itemSlug: 'main' });
 *   return { menu };
 * };
 * ```
 */
// Typed by slug, as getGlobals.
export async function getGlobalsFor<S extends FlatGlobalSlug>(
  event: { locals: App.Locals; depends?: (id: string) => void },
  globalSlug: S,
  options?: GlobalsOptions
): Promise<GlobalEntry<S> | null>;
export async function getGlobalsFor<S extends RepeatableGlobalSlug>(
  event: { locals: App.Locals; depends?: (id: string) => void },
  globalSlug: S,
  options: GlobalsOptions & ({ itemSlug: string } | { itemId: string })
): Promise<GlobalEntry<S> | null>;
export async function getGlobalsFor<S extends RepeatableGlobalSlug>(
  event: { locals: App.Locals; depends?: (id: string) => void },
  globalSlug: S,
  options?: GlobalsOptions
): Promise<GlobalList<GlobalEntry<S>>>;
export async function getGlobalsFor<T extends GlobalTypes = GlobalTypes>(
  event: { locals: App.Locals; depends?: (id: string) => void },
  globalSlug: string,
  options: GlobalsOptions & { itemSlug: string }
): Promise<GlobalsSingleResult<T>>;
export async function getGlobalsFor<T extends GlobalTypes = GlobalTypes>(
  event: { locals: App.Locals; depends?: (id: string) => void },
  globalSlug: string,
  options: GlobalsOptions & { itemId: string }
): Promise<GlobalsSingleResult<T>>;
export async function getGlobalsFor<T extends GlobalTypes = GlobalTypes>(
  event: { locals: App.Locals; depends?: (id: string) => void },
  globalSlug: string,
  options?: GlobalsOptions
): Promise<GlobalsMultipleResult<T>>;
export async function getGlobalsFor<T extends GlobalTypes = GlobalTypes>(
  event: { locals: App.Locals; depends?: (id: string) => void },
  globalSlug: string,
  options?: GlobalsOptions
): Promise<GlobalsSingleResult<T> | GlobalsMultipleResult<T>> {
  if (typeof event.depends === 'function') {
    try {
      event.depends('sailor:content-locale');
    } catch {
      // depends() may throw outside a load context — ignore.
    }
  }
  return getGlobals<T>(globalSlug, {
    ...options,
    locale: options?.locale ?? event.locals.contentLocale,
    user: options?.user ?? (event.locals.user as any) ?? null
  });
}

/**
 * Read globals without the type-level `access` rule, for Sailor itself (the
 * search index, hooks) where there is no user to check. Not part of the
 * public `sailorcms/utils/data` API, which always checks.
 */
export async function readGlobal<T extends GlobalTypes = GlobalTypes>(
  globalSlug: string,
  options?: GlobalsOptions
): Promise<GlobalsSingleResult<T> | GlobalsMultipleResult<T>> {
  return _loadGlobalImpl<T>(globalSlug, options, false);
}

async function _loadGlobalImpl<T extends GlobalTypes = GlobalTypes>(
  globalSlug: string,
  options: GlobalsOptions | undefined,
  checkAccess: boolean
): Promise<GlobalsSingleResult<T> | GlobalsMultipleResult<T>> {
  const {
    itemSlug,
    itemId,
    parentId,
    siblingOf,
    excludeCurrent = true,
    withRelations = true,
    withTags = false,
    loadFullFileObjects = false,
    includeTranslations = false,
    status = 'published',
    groupBy,
    orderBy = 'sort',
    order = 'asc',
    limit,
    offset = 0,
    baseUrl,
    currentPage,
    routePattern,
    whereRelated,
    user: _user, // Reserved for future ACL implementation
    locale,
    fallback
  } = options || {};

  // Determine if this is a single item query
  const isSingleQuery = !!(itemSlug || itemId);

  // routePattern → baseUrl derivation, same shape as collections — see
  // `_loadCollectionImpl` for the rationale.
  let resolvedBaseUrl = baseUrl;
  if (!resolvedBaseUrl && routePattern) {
    const { defaultLocale } = getContentSettings();
    if (defaultLocale) {
      const section = routePattern.replace(/^\/+/, '') || undefined;
      resolvedBaseUrl = buildLocaleHref({
        locale: locale ?? defaultLocale,
        translation: null,
        section
      });
    } else {
      resolvedBaseUrl = routePattern;
    }
  }

  try {
    // Get global type definition
    const globalType = await db.query.globalTypes.findFirst({
      where: eq(globalTypes.slug, globalSlug)
    });

    if (!globalType) {
      console.warn(`Global type '${globalSlug}' not found`);
      return isSingleQuery ? null : { items: [], total: 0, hasMore: false };
    }

    if (checkAccess) {
      // Enforce type-level access before any DB work. Throws AccessDeniedError
      // on miss — never returns silently. Default rule is 'public' so untouched
      // templates keep their current behavior.
      const persistedOptions = globalType.options ? JSON.parse(globalType.options) : {};
      assertAccess(persistedOptions.access, _user, `Global '${globalSlug}'`);
    }

    const isFlat = globalType.data_type === 'flat';

    // Handle singleton globals
    if (isFlat) {
      if (whereRelated) {
        log.warn(
          `getGlobals('${globalSlug}'): whereRelated ignored — singleton globals have a single row and no junction to filter.`
        );
      }
      return await handleSingleGlobalItem<T>(globalSlug, globalType, {
        withRelations,
        withTags,
        loadFullFileObjects,
        includeTranslations,
        status,
        locale,
        fallback
      });
    }

    if (isSingleQuery) {
      return await handleSingleGlobalItem<T>(globalSlug, globalType, {
        itemSlug,
        itemId,
        withRelations,
        withTags,
        loadFullFileObjects,
        includeTranslations,
        status,
        locale,
        fallback
      });
    }

    return await handleGlobalList<T>(globalSlug, globalType, {
      parentId,
      siblingOf,
      excludeCurrent,
      withRelations,
      withTags,
      loadFullFileObjects,
      includeTranslations,
      status,
      groupBy,
      orderBy,
      order,
      limit,
      offset,
      baseUrl: resolvedBaseUrl,
      currentPage,
      whereRelated,
      locale,
      fallback
    });
  } catch (err) {
    // Access failures must propagate — otherwise they become a silent empty
    // result, which is the exact failure mode the type-level gate exists to
    // prevent.
    if (err instanceof AccessDeniedError) throw err;
    const errorMessage = err instanceof Error ? err.message : 'Unknown error';
    console.error(`Failed to load globals '${globalSlug}':`, errorMessage);
    return isSingleQuery ? null : { items: [], total: 0, hasMore: false };
  }
}

/**
 * One global item: the singleton of a flat global, or a repeatable item by id
 * or slug. For a localized global the item is the requested locale's
 * translation merged onto the main row, with `_localeId`, `locale`, and
 * `isFallback` + `requestedLocale` when the default locale stood in.
 */
async function handleSingleGlobalItem<T extends GlobalTypes = GlobalTypes>(
  globalSlug: string,
  globalType: any,
  options: {
    itemSlug?: string;
    itemId?: string;
    withRelations: boolean;
    withTags: boolean;
    loadFullFileObjects: boolean;
    includeTranslations: boolean;
    status: RelationStatus;
    locale?: string;
    fallback?: 'default' | 'strict';
  }
): Promise<GlobalsSingleResult<T>> {
  const { itemSlug, itemId, status, locale, fallback } = options;
  const resolved = await resolveItem(
    'global',
    globalSlug,
    { id: itemId, slug: itemSlug },
    {
      locale,
      status,
      missing: fallback === 'strict' ? 'strict' : fallback === 'default' ? 'fallback' : undefined
    }
  );

  if (!resolved) {
    if (globalType.data_type === 'flat') await warnFlatGlobalMissing(globalSlug);
    return null;
  }

  const item = await enrichGlobalItem<T>(resolved.row, globalSlug, globalType, {
    withRelations: options.withRelations,
    withTags: options.withTags,
    loadFullFileObjects: options.loadFullFileObjects,
    includeTranslations: options.includeTranslations,
    status
  });
  const chain = item ? await itemPathChain('global', globalSlug, resolved.itemId, locale) : null;
  if (!chain) return item;
  return {
    ...item,
    url: chain.path,
    breadcrumbs: chain.parents.map((parent) => ({
      label: parent.title ?? '',
      url: parent.path,
      isActive: false,
      isCurrent: false
    }))
  } as T;
}

/**
 * Say why a flat global came back empty. It's a singleton keyed by id ==
 * slug, so a row with any other id is invisible; name that rather than a
 * vague "not found".
 */
async function warnFlatGlobalMissing(globalSlug: string): Promise<void> {
  const globalTable = (schema as any)[`global_${globalSlug}`];
  if (!globalTable) return;
  const mismatched = await db
    .select({ id: globalTable.id })
    .from(globalTable)
    .where(ne(globalTable.id, globalSlug))
    .limit(1);
  if (mismatched.length > 0) {
    console.warn(
      `Flat global '${globalSlug}': a row exists with id '${mismatched[0].id}', but singleton globals must be keyed by slug (row id = slug) — so it's invisible to getGlobals('${globalSlug}'). Fix the row id; run 'npx sailor doctor' (globals:flat-id-mismatch) to locate it.`
    );
  } else {
    console.warn(`Global data for '${globalSlug}' not found`);
  }
}

/**
 * A page of a repeatable or relational global's items. For a localized global
 * each item is its translation in the requested locale; with
 * `fallback: 'default'` (the settings' default) items without one show in the
 * default locale, marked `isFallback` + `requestedLocale`.
 */
async function handleGlobalList<T extends GlobalTypes = GlobalTypes>(
  globalSlug: string,
  globalType: any,
  options: {
    parentId?: string;
    siblingOf?: string;
    excludeCurrent: boolean;
    withRelations: boolean;
    withTags: boolean;
    loadFullFileObjects: boolean;
    includeTranslations: boolean;
    status: RelationStatus;
    groupBy?: string;
    orderBy: string;
    order: 'asc' | 'desc';
    limit?: number;
    offset: number;
    baseUrl?: string;
    currentPage?: number;
    whereRelated?: {
      field: string;
      value: string | string[];
      recursive?: boolean;
    };
    locale?: string;
    fallback?: 'default' | 'strict';
  }
): Promise<GlobalsMultipleResult<T>> {
  const {
    parentId,
    siblingOf,
    excludeCurrent,
    status,
    groupBy,
    orderBy,
    order,
    limit,
    offset,
    baseUrl,
    currentPage,
    whereRelated,
    locale,
    fallback
  } = options;

  const source = listSource('global', globalSlug, {
    locale,
    status,
    missing: fallback === 'strict' ? 'strict' : fallback === 'default' ? 'fallback' : undefined
  });
  if (!source) {
    console.warn(`Global table for '${globalSlug}' not found in schema`);
    return { items: [], total: 0, hasMore: false };
  }
  const { main, column } = source;
  const conditions: SQL[] = [...source.where];

  // Relationship filtering: the junction's owners are translations when localized
  if (whereRelated) {
    const resolved = await resolveRelationFilter({
      ownerType: 'global',
      ownerSlug: globalSlug,
      relationField: whereRelated.field,
      targetValues: whereRelated.value,
      recursive: whereRelated.recursive || false,
      resolveDescendants: getAllDescendantItems
    });
    conditions.push(
      resolved.ownerIds.length > 0 ? inArray(source.ownerId, resolved.ownerIds) : sql`1 = 0`
    );
  }

  const parentColumn = column('parent_id');
  if (parentId && parentColumn) conditions.push(eq(parentColumn, parentId));

  if (siblingOf) {
    const sibling = await resolveItem(
      'global',
      globalSlug,
      { id: siblingOf },
      {
        locale,
        status: 'all',
        missing: 'fallback'
      }
    );
    const siblingParent = sibling?.row.parent_id as string | null | undefined;
    if (siblingParent && parentColumn) {
      conditions.push(eq(parentColumn, siblingParent));
      if (excludeCurrent) conditions.push(ne(main.id, siblingOf));
    } else {
      conditions.push(sql`1 = 0`);
    }
  }

  const where = and(...conditions);
  const orderColumn = orderBy ? column(orderBy) : null;
  let query = source
    .from({ id: main.id, ownerId: source.ownerId, isFallback: source.isFallback })
    .where(where);
  if (orderColumn) query = query.orderBy(order === 'desc' ? desc(orderColumn) : asc(orderColumn));
  if (limit) query = query.limit(limit).offset(offset);

  const [countResult, listed] = await Promise.all([
    source.from({ count: count() }).where(where),
    query
  ]);
  const total = Number(countResult[0]?.count ?? 0);
  const items = await hydrate('global', globalSlug, listed, source.locale);

  const paths = basePathOf('global', globalSlug)
    ? await itemPaths('global', globalSlug, source.locale)
    : null;
  const enrichedItems = await Promise.all(
    items.map((item: Record<string, any>, i: number) =>
      enrichGlobalItem<T>(
        paths ? { ...item, url: paths.get(listed[i].id)?.path } : item,
        globalSlug,
        globalType,
        {
          withRelations: options.withRelations,
          withTags: options.withTags,
          loadFullFileObjects: options.loadFullFileObjects,
          includeTranslations: options.includeTranslations,
          status
        }
      )
    )
  );

  const result: GlobalsMultipleResult<T> = {
    items: enrichedItems,
    total,
    hasMore: limit ? offset + listed.length < total : false
  };

  if (limit && baseUrl) {
    const pageNum = currentPage || Math.floor(offset / limit) + 1;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    result.pagination = {
      page: pageNum,
      pageSize: limit,
      totalItems: total,
      totalPages,
      hasNextPage: pageNum < totalPages,
      hasPreviousPage: pageNum > 1
    };
  }

  if (groupBy) result.grouped = groupItemsByField(enrichedItems, groupBy);

  return result;
}

/**
 * Per-item translations enrichment for globals. One row per (item × locale)
 * in `<global>_locales`. Cheap single query keyed on the FK. Returns an
 * empty array for non-localized globals. `slug` / `status` columns may not
 * exist on every locales table (slug is optional on flat globals; status
 * defaults from CORE_FIELDS for repeatable) — defensively project only
 * what's present.
 */
async function loadGlobalTranslations(
  itemId: string,
  globalSlug: string
): Promise<
  Array<{
    locale: string;
    slug: string | null;
    status: string | null;
    updated_at: Date | string | null;
  }>
> {
  if (!isLocalizedGlobal(globalSlug)) return [];
  const localesTable = (schema as any)[`global_${globalSlug}_locales`];
  if (!localesTable) return [];
  const projection: Record<string, any> = { locale: localesTable.locale };
  if (localesTable.slug) projection.slug = localesTable.slug;
  if (localesTable.status) projection.status = localesTable.status;
  if (localesTable.updated_at) projection.updated_at = localesTable.updated_at;
  try {
    const rows = await db
      .select(projection)
      .from(localesTable)
      .where(eq(localesTable[`${globalSlug}_id`], itemId));
    return rows.map((r: any) => ({
      locale: r.locale,
      slug: r.slug ?? null,
      status: r.status ?? null,
      updated_at: r.updated_at ?? null
    }));
  } catch {
    return [];
  }
}

/**
 * Enrich a single global item with relations, tags, and data
 */
async function enrichGlobalItem<T extends GlobalTypes = GlobalTypes>(
  item: Record<string, any>,
  globalSlug: string,
  globalType: Record<string, any>,
  options: {
    withRelations: boolean;
    withTags: boolean;
    loadFullFileObjects: boolean;
    includeTranslations?: boolean;
    status: RelationStatus;
  }
): Promise<T> {
  const { withRelations, withTags, loadFullFileObjects, includeTranslations, status } = options;

  const enrichedItem: any = {
    ...item,
    created_at: parseDate(item.created_at),
    updated_at: parseDate(item.updated_at)
  };

  // Load tags if requested. Tags live under `taggable_type = 'global_<slug>'`
  // for both modes. For localized globals the `taggable_id` is the `_locales`
  // row id (callers pass it as `_localeId`); ids never collide across modes
  // so the type discriminator stays mode-agnostic.
  if (withTags) {
    try {
      const taggableType = `global_${globalSlug}`;
      const taggableId = (enrichedItem as any)._localeId ?? enrichedItem.id;
      const tags = await TagService.getTagsForEntity(taggableType, taggableId);
      const globalFields = fieldsOf('global', globalSlug);
      Object.entries(globalFields).forEach(([fieldName, fieldDef]) => {
        if ((fieldDef as any).type === 'tags') {
          enrichedItem[fieldName] = tags;
        }
      });
    } catch (err) {
      console.warn(`Failed to load tags for global '${globalSlug}':`, err);
    }
  }

  // Child data: arrays, files, relations
  if (withRelations) {
    try {
      await loadGlobalFields(
        enrichedItem,
        globalSlug,
        fieldsOf('global', globalSlug),
        loadFullFileObjects,
        status
      );
    } catch (err) {
      console.warn(`Failed to load global data for '${globalSlug}':`, err);
    }
  }

  if (includeTranslations) {
    enrichedItem.translations = await loadGlobalTranslations(enrichedItem.id, globalSlug);
  }

  await attachEditRefs('global', globalSlug, enrichedItem);

  return enrichedItem as T;
}

/**
 * Utility to get all available global types
 *
 * @example
 * ```typescript
 * const globalTypes = await getAvailableGlobalTypes();
 * // Returns: ['navigation', 'settings', 'footer', ...]
 * ```
 */
export async function getAvailableGlobalTypes(): Promise<string[]> {
  const globalTypes = await db.query.globalTypes.findMany();
  return globalTypes.map((gt: any) => gt.slug);
}

/**
 * Utility to check if a global type exists
 *
 * @example
 * ```typescript
 * if (await globalTypeExists('site_settings')) {
 *   // Global type is available
 * }
 * ```
 */
export async function globalTypeExists(globalType: string): Promise<boolean> {
  const availableTypes = await getAvailableGlobalTypes();
  return availableTypes.includes(globalType);
}

/**
 * A title for an item created without one, as a public form usually does:
 * the template's `titleField` value, else its singular name. Every
 * repeatable global has a required `title`.
 */
function fallbackTitle(def: any, data: Record<string, unknown>): string {
  const field = def.options?.titleField;
  const value = field ? data[field] : undefined;
  if (typeof value === 'string' && value.trim()) return value;
  return def.name?.singular ?? def.slug ?? 'Item';
}

export interface CreateGlobalItemOptions {
  /** Slug of a repeatable or relational global, e.g. `'submissions'`. */
  slug: string;
  /** Field values for the new item, as the admin would save them. */
  data: Record<string, unknown>;
  /** User id stored as `author` + `last_modified_by`. Defaults to `null` (anonymous). */
  authorId?: string | null;
  /** Defaults to `'published'`. */
  status?: string;
  /** For localized globals: the translation to create. Defaults to the default locale. */
  locale?: string;
}

export interface CreateGlobalItemResult {
  id: string;
}

/**
 * Create one item in a repeatable or relational global. Use this from
 * public-facing endpoints (contact form, newsletter signup, anything where a
 * visitor writes to a CMS-managed table) instead of reaching into `core/db`
 * directly.
 *
 * It saves the way the admin does: arrays, files, relations and tags are
 * written along with the item, localized globals get a translation, the item
 * is added to the search index and the template's `afterCreate` hook runs
 * (with `ctx.user` null when anonymous). Without a `title` in `data`, the item
 * is titled by its `titleField` value, else the template's singular name. Throws when the save fails, for
 * instance when a required field is missing or `data.id` is already taken.
 *
 * Does NOT enforce the global's `access.roles` — this helper is intended for
 * trusted server contexts that have already validated input (e.g. a
 * `+server.ts` route after CAPTCHA verification). Singleton globals
 * (`dataType: 'flat'`) have one item already and aren't supported.
 *
 * @example
 * ```ts
 * import { createGlobalItem } from 'sailorcms/utils/data';
 *
 * const { id } = await createGlobalItem({
 *   slug: 'submissions',
 *   data: { subject, name, email, phone, message, inquiry_status: 'new' }
 * });
 * ```
 */
export async function createGlobalItem(
  opts: CreateGlobalItemOptions
): Promise<CreateGlobalItemResult> {
  const { slug, data, authorId = null, status = 'published', locale } = opts;

  const def = (globalDefinitions as Record<string, any>)[slug];
  if (!def) throw new Error(`Unknown global '${slug}'`);
  if (def.dataType === 'flat') {
    throw new Error(
      `createGlobalItem does not support singleton globals (slug='${slug}'); use the admin save path for these`
    );
  }

  // Lazy: the search index reads globals through this module, and the save
  // module reaches the search index, so a static import would be a cycle.
  const { saveEntity } = await import('sailorcms/core/content/save.server');
  const result = await saveEntity({
    kind: 'global',
    slug,
    id: typeof data.id === 'string' && data.id ? data.id : generateUUID(),
    data: { status, title: fallbackTitle(def, data), ...data },
    locale,
    user: authorId ? { id: authorId } : null,
    allow: { create: true, update: false }
  });
  if (!result.success) throw new Error(result.error);
  return { id: result.itemId };
}
