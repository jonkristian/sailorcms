import { dev } from '$app/env';
import { log } from 'sailorcms/core/utils/logger';
import { db } from 'sailorcms/core/db/index.server';
import { sql, ne, eq, and, asc, desc, count, inArray, type SQL } from 'drizzle-orm';
import { hydrate, listSource, resolveItem } from 'sailorcms/core/content/rows.server';
import { loadChildren } from 'sailorcms/core/content/children.server';
import {
  loadBlocksForCollection,
  loadGroupedBlocksForCollection,
  type BlockWithRelations,
  type BlockOrGroup
} from './blocks';
import type { BlockTypes, CollectionMap, CollectionTypes } from '$sailor/generated/types';
import type { TypedBlockOrGroup } from '../blocks';
import type { EditRef } from 'sailorcms/core/edit/edit-ref';
import type { Pagination } from 'sailorcms/core/types';
import type { BreadcrumbItem } from '../types';
import { getCollectionType } from 'sailorcms/core/utils/db.server';
import * as schema from '$sailor/generated/schema';
import { fieldConfigurations } from '$sailor/generated/fields';
import { getGlobals } from './globals';
import { type RelationStatus } from 'sailorcms/core/data/loaders/relation-loader';
import { resolveRelationFilter } from 'sailorcms/core/data/loaders/relation-filter';
import { assertAccess, AccessDeniedError } from './access';
import { attachEditRefs } from 'sailorcms/core/edit/edit-mode.server';
import { parseDate, groupItemsByField } from './internal';
// Internal use of the pure i18n config helper. Re-export below makes it part
// of this module's public surface for back-compat with existing server-side
// imports (`sailorcms/utils/data/collections`); client-bundled callers
// should import from `sailorcms/utils/i18n` instead.
import {
  getContentSettings as getContentSettingsInternal,
  buildLocaleHref as buildLocaleHrefInternal
} from 'sailorcms/core/settings/i18n';

/**
 * True if the consumer marked this collection `localized: true` in its
 * template. Read at runtime from the generated `fields.ts` so the read path
 * branches without re-parsing templates.
 */
function isLocalizedCollection(slug: string): boolean {
  return (fieldConfigurations as any).collections?.[slug]?.localized === true;
}

// Re-export the pure i18n config helpers from their canonical home in
// `core/settings/i18n`. Server-side callers can keep importing from here;
// client-bundled callers should import from `sailorcms/utils/i18n` to
// avoid pulling in this module's `db` dependency chain.
export {
  getContentSettings,
  getContentLocales,
  getDefaultLocale,
  getUrlLangs,
  urlToContentLocale,
  contentToUrlLang,
  buildLocaleHref,
  buildLocaleHomeHref,
  buildLocalePath,
  defaultLangParamMatcher,
  extractTranslations,
  dependsOnContentLocale,
  CONTENT_LOCALE_DEP,
  type BuildLocaleHrefOptions
} from 'sailorcms/core/settings/i18n';

/**
 * A collection item's child data: files, arrays, relations, reverse fields
 * and tags, keyed on its translation when localized.
 */
async function loadCollectionFields(
  collection: any,
  collectionSlug: string,
  collectionSchema: Record<string, any>,
  loadFullFileObjects: boolean = false,
  status: RelationStatus = 'published'
): Promise<void> {
  await loadChildren('collection', collectionSlug, collection, {
    ownerId: collection._localeId ?? collection.id,
    mode: 'site',
    fields: collectionSchema,
    fullFiles: loadFullFileObjects,
    status
  });
}

type User = {
  id: string;
  email: string;
  name: string;
  role: string;
  image?: string | null;
};

// Enhanced collection item type that extends generated types with utility fields
export type CollectionItem = {
  url: string; // Auto-generated URL for the item
  breadcrumbs?: BreadcrumbItem[]; // Auto-generated breadcrumb trail
  // Flat list with `includeBlocks: true`; the grouping tree (blocks + group
  // nodes) with `includeBlocks: 'grouped'`. BlockOrGroup covers both.
  blocks?: BlockOrGroup[];
  [key: string]: any; // Dynamic fields from the collection
};

export interface CollectionsOptions {
  // Single item queries
  itemSlug?: string; // Get specific item by slug
  itemId?: string; // Get specific item by ID

  // Multiple item queries
  parentId?: string; // Get children of this parent
  siblingOf?: string; // Get siblings of this item
  excludeCurrent?: boolean; // For siblings query (default: true)

  // Content options
  status?: 'published' | 'draft' | 'all'; // Default: 'published'
  includeBlocks?: boolean | 'grouped'; // true = flat blocks, 'grouped' = grouping tree (default: true)
  includeBreadcrumbs?: boolean; // Generate breadcrumb navigation (default: false)
  includeAuthors?: boolean; // Populate author details (default: false)
  /**
   * Attach `translations: Array<{ locale, slug, status, updated_at }>` to
   * each returned item — one entry per row in `<collection>_locales` for
   * that item. Use for language switchers, `<link rel="alternate" hreflang>`
   * generation, sitemaps, and staleness comparison (each translation's
   * `updated_at` against the default locale's tells you whether a sibling
   * may be out of date). Opt-in: costs one extra query per item. Always
   * empty for non-localized collections.
   */
  includeTranslations?: boolean;
  /**
   * File fields (the item's and its blocks') as file objects with url, alt and
   * title instead of file ids. For rendering; ids are enough for links and
   * `getImage`. Default: false, as for globals.
   */
  loadFullFileObjects?: boolean;

  // Filtering and ordering
  /**
   * Field to order by. `'relation'` orders by the junction's `inverse_sort`
   * — the position the related target assigned — and is only meaningful
   * alongside `whereRelated`; without it the ordering is skipped.
   */
  orderBy?: string; // Default: 'created_at'
  order?: 'asc' | 'desc'; // Default: 'desc'
  groupBy?: string;
  limit?: number;
  offset?: number;

  // Pagination URL generation
  baseUrl?: string;
  currentPage?: number;
  /**
   * Sugar over `baseUrl` for localized list routes. Pass the *unprefixed*
   * route pattern (e.g. `'/blog'`) and pagination URLs get the correct
   * locale prefix applied based on `urlStrategy` + resolved `locale` —
   * `/blog?page=2` for the default locale under `'default-at-root'`,
   * `/no/blog?page=2` for non-default (or every locale under `'symmetric'`).
   *
   * Equivalent to `baseUrl: buildLocaleHref({ locale, translation: null,
   * section: 'blog' })`. Explicit `baseUrl` always wins. Reads
   * `urlStrategy`/`defaultLocale`/`urlAliases` from settings.
   *
   * No-op when i18n isn't configured (`baseUrl` falls back to `routePattern`
   * unchanged) — safe to leave on a non-localized collection's call.
   */
  routePattern?: string;

  // Relationship filtering
  whereRelated?: {
    field: string; // The relation field name (e.g., 'categories')
    value: string | string[]; // Category slug(s) to filter by
    recursive?: boolean; // Include all descendant categories (default: false)
  };

  // Security
  user?: User | null; // User context for ACL filtering

  // Localization (only meaningful for collections declared `localized: true`)
  /**
   * BCP-47 locale to fetch (e.g. `'en'`, `'nb-NO'`). Defaults to
   * `content.i18n.default` from settings when unset. Ignored for
   * non-localized collections.
   */
  locale?: string;
  /**
   * Behavior when the requested locale has no row for an item:
   * - `'default'`: return the default-locale row with `isFallback: true` and
   *   `requestedLocale: <asked-for code>` so consumers can render a banner.
   * - `'strict'`: return null (single-item) or omit (multi-item).
   * Defaults to `content.i18n.fallback` from settings, then `'default'`.
   */
  fallback?: 'default' | 'strict';
}

// Return types with generic support
export type CollectionsSingleResult<T extends CollectionTypes = CollectionTypes> =
  | (T & {
      url: string;
      breadcrumbs?: BreadcrumbItem[];
      blocks?: BlockWithRelations[];
    })
  | null;

export type CollectionsMultipleResult<T extends CollectionTypes = CollectionTypes> = {
  items: (T & {
    url: string;
    breadcrumbs?: BreadcrumbItem[];
    blocks?: BlockWithRelations[];
  })[];
  total: number;
  hasMore: boolean;
  pagination?: Pagination;
  grouped?: Record<
    string,
    (T & {
      url: string;
      breadcrumbs?: BreadcrumbItem[];
      blocks?: BlockWithRelations[];
    })[]
  >;
};

/**
 * An item of a known collection as `getCollections` returns it: the generated
 * type plus what the read adds. `B` is what its blocks are, flat or grouped.
 */
export type CollectionEntry<S extends keyof CollectionMap, B = BlockTypes> = CollectionMap[S] & {
  url: string;
  breadcrumbs?: BreadcrumbItem[];
  blocks?: B[];
  /** With `includeTranslations`: the item's languages. */
  translations?: Array<{ locale: string; slug?: string; status?: string; updated_at?: Date }>;
  /** Set when another language's row stands in for the one asked for. */
  isFallback?: boolean;
  requestedLocale?: string;
  /** For an editor in edit mode: what `edit()` reads. */
  _edit?: EditRef;
};

/** A list of items, as a known collection returns it. */
export type CollectionList<I> = {
  items: I[];
  total: number;
  hasMore: boolean;
  pagination?: Pagination;
  grouped?: Record<string, I[]>;
};

type SingleOptions = CollectionsOptions & ({ itemSlug: string } | { itemId: string });
type Grouped = { includeBlocks: 'grouped' };

/**
 * Get collections - single function for all collection queries
 *
 * ⚠️  SECURITY: Always pass user context for permission filtering in production!
 * Without user context, this function returns ALL content regardless of permissions.
 *
 * @example
 * ```typescript
 * // Multiple items (properly typed)
 * const posts = await getCollections<Post>('posts', { user: locals.user });
 * const children = await getCollections<Page>('pages', { parentId: 'parent-id', user: locals.user });
 * const siblings = await getCollections<Page>('pages', { siblingOf: 'item-id', user: locals.user });
 *
 * // Single items (properly typed)
 * const post = await getCollections<Post>('posts', { itemSlug: 'my-post', user: locals.user });
 * const page = await getCollections<Page>('pages', { itemId: 'item-id', user: locals.user });
 *
 * // With pagination
 * const posts = await getCollections<Post>('posts', {
 *   limit: 10,
 *   currentPage: 2,
 *   baseUrl: '/blog',
 *   user: locals.user
 * });
 *
 * // Filter by related content
 * const techPosts = await getCollections<Post>('posts', {
 *   whereRelated: { field: 'categories', value: 'technology' },
 *   user: locals.user
 * });
 * ```
 */
// Overloads for a collection the project defines, by its slug: the result is
// its generated type, with no cast. Listed first; any other slug, or an
// explicit type argument, falls through to the generic ones below.
export async function getCollections<S extends keyof CollectionMap>(
  collectionSlug: S,
  options: SingleOptions & Grouped
): Promise<CollectionEntry<S, TypedBlockOrGroup> | null>;
export async function getCollections<S extends keyof CollectionMap>(
  collectionSlug: S,
  options: SingleOptions
): Promise<CollectionEntry<S> | null>;
export async function getCollections<S extends keyof CollectionMap>(
  collectionSlug: S,
  options: CollectionsOptions & Grouped
): Promise<CollectionList<CollectionEntry<S, TypedBlockOrGroup>>>;
export async function getCollections<S extends keyof CollectionMap>(
  collectionSlug: S,
  options?: CollectionsOptions
): Promise<CollectionList<CollectionEntry<S>>>;
// Overload: single item + `includeBlocks: 'grouped'` → `.blocks` is the grouping
// tree (`BlockOrGroup[]`), so a page loads its item and grouped blocks in one
// call — no separate `getBlockTree(item.id)` round-trip. Listed before the plain
// single-item overloads so the more specific options shape wins.
export async function getCollections<T extends CollectionTypes = CollectionTypes>(
  collectionSlug: string,
  options: CollectionsOptions & { itemSlug: string; includeBlocks: 'grouped' }
): Promise<(T & { url: string; breadcrumbs?: BreadcrumbItem[]; blocks?: BlockOrGroup[] }) | null>;
export async function getCollections<T extends CollectionTypes = CollectionTypes>(
  collectionSlug: string,
  options: CollectionsOptions & { itemId: string; includeBlocks: 'grouped' }
): Promise<(T & { url: string; breadcrumbs?: BreadcrumbItem[]; blocks?: BlockOrGroup[] }) | null>;
// Overload: When itemSlug or itemId is provided, return single result
export async function getCollections<T extends CollectionTypes = CollectionTypes>(
  collectionSlug: string,
  options: CollectionsOptions & { itemSlug: string }
): Promise<CollectionsSingleResult<T>>;
export async function getCollections<T extends CollectionTypes = CollectionTypes>(
  collectionSlug: string,
  options: CollectionsOptions & { itemId: string }
): Promise<CollectionsSingleResult<T>>;
// Overload: Otherwise, return multiple result
export async function getCollections<T extends CollectionTypes = CollectionTypes>(
  collectionSlug: string,
  options?: CollectionsOptions
): Promise<CollectionsMultipleResult<T>>;
// Implementation — public path, access rule enforced.
export async function getCollections<T extends CollectionTypes = CollectionTypes>(
  collectionSlug: string,
  options?: CollectionsOptions
): Promise<CollectionsSingleResult<T> | CollectionsMultipleResult<T>> {
  return _loadCollectionImpl<T>(collectionSlug, options, true);
}

/**
 * Sugar over `getCollections` that pulls `locale` and `user` off `event` so
 * localized loaders don't have to thread either through manually. Picks:
 *
 *   - `locale` from `options.locale` ?? `event.locals.contentLocale` ??
 *     `getContentSettings().defaultLocale`
 *   - `user` from `options.user` ?? `event.locals.user ?? null`
 *
 * Also stamps `event.depends('sailor:content-locale')` automatically so the
 * load re-runs on locale-prefix navigation (paired with `watchContentLocale`
 * in your client layout). No need to call `dependsOnContentLocale(event)`
 * separately.
 *
 * Use in localized route loaders:
 *
 * ```ts
 * // src/routes/(site)/[[lang=lang]]/pages/[slug]/+page.server.ts
 * import { getCollectionsFor } from 'sailorcms/utils/data';
 *
 * export const load = async (event) => {
 *   const page = await getCollectionsFor(event, 'pages', {
 *     itemSlug: event.params.slug,
 *     includeTranslations: true
 *   });
 *   return { page };
 * };
 * ```
 *
 * Existing `getCollections(slug, opts)` stays — for unchanged behavior or
 * non-localized reads. `getCollectionsFor` is the sugar for the "this is a
 * request-scoped read" common case.
 */
// Typed by slug, as getCollections.
export async function getCollectionsFor<S extends keyof CollectionMap>(
  event: { locals: App.Locals; depends?: (id: string) => void },
  collectionSlug: S,
  options: SingleOptions & Grouped
): Promise<CollectionEntry<S, TypedBlockOrGroup> | null>;
export async function getCollectionsFor<S extends keyof CollectionMap>(
  event: { locals: App.Locals; depends?: (id: string) => void },
  collectionSlug: S,
  options: SingleOptions
): Promise<CollectionEntry<S> | null>;
export async function getCollectionsFor<S extends keyof CollectionMap>(
  event: { locals: App.Locals; depends?: (id: string) => void },
  collectionSlug: S,
  options: CollectionsOptions & Grouped
): Promise<CollectionList<CollectionEntry<S, TypedBlockOrGroup>>>;
export async function getCollectionsFor<S extends keyof CollectionMap>(
  event: { locals: App.Locals; depends?: (id: string) => void },
  collectionSlug: S,
  options?: CollectionsOptions
): Promise<CollectionList<CollectionEntry<S>>>;
// Single item + grouped blocks in one call — see the matching getCollections overload.
export async function getCollectionsFor<T extends CollectionTypes = CollectionTypes>(
  event: { locals: App.Locals; depends?: (id: string) => void },
  collectionSlug: string,
  options: CollectionsOptions & { itemSlug: string; includeBlocks: 'grouped' }
): Promise<(T & { url: string; breadcrumbs?: BreadcrumbItem[]; blocks?: BlockOrGroup[] }) | null>;
export async function getCollectionsFor<T extends CollectionTypes = CollectionTypes>(
  event: { locals: App.Locals; depends?: (id: string) => void },
  collectionSlug: string,
  options: CollectionsOptions & { itemId: string; includeBlocks: 'grouped' }
): Promise<(T & { url: string; breadcrumbs?: BreadcrumbItem[]; blocks?: BlockOrGroup[] }) | null>;
export async function getCollectionsFor<T extends CollectionTypes = CollectionTypes>(
  event: { locals: App.Locals; depends?: (id: string) => void },
  collectionSlug: string,
  options: CollectionsOptions & { itemSlug: string }
): Promise<CollectionsSingleResult<T>>;
export async function getCollectionsFor<T extends CollectionTypes = CollectionTypes>(
  event: { locals: App.Locals; depends?: (id: string) => void },
  collectionSlug: string,
  options: CollectionsOptions & { itemId: string }
): Promise<CollectionsSingleResult<T>>;
export async function getCollectionsFor<T extends CollectionTypes = CollectionTypes>(
  event: { locals: App.Locals; depends?: (id: string) => void },
  collectionSlug: string,
  options?: CollectionsOptions
): Promise<CollectionsMultipleResult<T>>;
export async function getCollectionsFor<T extends CollectionTypes = CollectionTypes>(
  event: { locals: App.Locals; depends?: (id: string) => void },
  collectionSlug: string,
  options?: CollectionsOptions
): Promise<CollectionsSingleResult<T> | CollectionsMultipleResult<T>> {
  // Best-effort depends() — only available on load events, not all RequestEvent
  // variants (handlers, hooks). Silently skipped where unavailable.
  if (typeof event.depends === 'function') {
    try {
      event.depends('sailor:content-locale');
    } catch {
      // depends() may throw if called outside a load context — ignore.
    }
  }
  return getCollections<T>(collectionSlug, {
    ...options,
    locale: options?.locale ?? event.locals.contentLocale,
    user: options?.user ?? (event.locals.user as any) ?? null
  });
}

/**
 * Framework-internal read for collections. Skips the type-level `access` rule
 * because the caller is the framework itself (search index rebuild, hooks,
 * cron jobs) and has no user context to authenticate as. Re-exported from
 * `core/services/data-read.server.ts` as `readCollection` — that is the
 * canonical import path. Consumer code reads via `getCollections`.
 *
 * @internal
 */
export async function _loadCollectionUnchecked<T extends CollectionTypes = CollectionTypes>(
  collectionSlug: string,
  options?: CollectionsOptions
): Promise<CollectionsSingleResult<T> | CollectionsMultipleResult<T>> {
  return _loadCollectionImpl<T>(collectionSlug, options, false);
}

async function _loadCollectionImpl<T extends CollectionTypes = CollectionTypes>(
  collectionSlug: string,
  options: CollectionsOptions | undefined,
  checkAccess: boolean
): Promise<CollectionsSingleResult<T> | CollectionsMultipleResult<T>> {
  const {
    itemSlug,
    itemId,
    parentId,
    siblingOf,
    excludeCurrent = true,
    status = 'published',
    includeBlocks = true,
    includeBreadcrumbs = false,
    includeAuthors = false,
    includeTranslations = false,
    loadFullFileObjects = false,
    orderBy = 'created_at',
    order = 'desc',
    groupBy,
    limit,
    offset = 0,
    baseUrl,
    currentPage,
    routePattern,
    whereRelated,
    user,
    locale,
    fallback
  } = options || {};

  // Determine if this is a single item query
  const isSingleQuery = !!(itemSlug || itemId);

  // Resolve baseUrl from routePattern when explicit baseUrl wasn't passed.
  // Locale-prefix is applied via buildLocaleHref so paginated URLs respect
  // the configured urlStrategy without consumers hand-building `locale ===
  // defaultLocale ? '/blog' : '/${urlLang}/blog'` ternaries.
  let resolvedBaseUrl = baseUrl;
  if (!resolvedBaseUrl && routePattern) {
    const { defaultLocale } = getContentSettingsInternal();
    if (defaultLocale) {
      const section = routePattern.replace(/^\/+/, '') || undefined;
      resolvedBaseUrl = buildLocaleHrefInternal({
        locale: locale ?? defaultLocale,
        translation: null,
        section
      });
    } else {
      // No i18n configured — pass routePattern through unchanged.
      resolvedBaseUrl = routePattern;
    }
  }

  try {
    // Get the table dynamically from schema
    const table = schema[`collection_${collectionSlug}` as keyof typeof schema];
    if (!table) {
      console.error(`Collection '${collectionSlug}' not found in schema`);
      return isSingleQuery ? null : { items: [], total: 0, hasMore: false };
    }

    if (checkAccess) {
      // Enforce type-level access before any DB work. Throws AccessDeniedError
      // on miss — never returns silently. Default rule is 'public' so untouched
      // templates keep their current behavior.
      const collectionDef = await getCollectionType(collectionSlug);
      assertAccess(
        (collectionDef?.options as { access?: any })?.access,
        user,
        `Collection '${collectionSlug}'`
      );
    }

    // Handle single item queries
    if (isSingleQuery) {
      return await handleSingleCollectionItem<T>(collectionSlug, {
        itemSlug,
        itemId,
        status,
        includeBlocks,
        includeBreadcrumbs,
        includeAuthors,
        includeTranslations,
        loadFullFileObjects,
        locale,
        fallback
      });
    }

    // Handle multiple items queries
    return await handleMultipleCollectionItems<T>(collectionSlug, {
      parentId,
      siblingOf,
      excludeCurrent,
      status,
      includeBlocks,
      includeBreadcrumbs,
      includeAuthors,
      includeTranslations,
      loadFullFileObjects,
      orderBy,
      order,
      groupBy,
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
    console.error(`Failed to load collections '${collectionSlug}':`, errorMessage);
    return isSingleQuery ? null : { items: [], total: 0, hasMore: false };
  }
}

/**
 * One collection item by id or slug. For a localized collection the item is
 * the requested locale's translation merged onto the main row, with:
 *
 *   - `_localeId`: the translation row id, which child data hangs off
 *   - `locale`: the locale that backed the row
 *   - `isFallback` + `requestedLocale` (when falling back): the default
 *     locale's row stood in for a missing translation
 *
 * `item.id` is always the **main** row id, so it can be passed back to other
 * utilities (`getCollections({ itemId })`) whatever the language.
 */
async function handleSingleCollectionItem<T extends CollectionTypes = CollectionTypes>(
  collectionSlug: string,
  options: {
    itemSlug?: string;
    itemId?: string;
    status: string;
    includeBlocks: boolean | 'grouped';
    includeBreadcrumbs: boolean;
    includeAuthors: boolean;
    includeTranslations: boolean;
    loadFullFileObjects: boolean;
    locale?: string;
    fallback?: 'default' | 'strict';
  }
): Promise<CollectionsSingleResult<T>> {
  const { itemSlug, itemId, status, locale, fallback } = options;
  const resolved = await resolveItem(
    'collection',
    collectionSlug,
    { id: itemId, slug: itemSlug },
    {
      locale,
      status,
      missing: fallback === 'strict' ? 'strict' : fallback === 'default' ? 'fallback' : undefined
    }
  );
  if (!resolved) return null;

  const item = await enrichCollectionItem(resolved.row, collectionSlug, {
    includeBlocks: options.includeBlocks,
    includeBreadcrumbs: options.includeBreadcrumbs,
    includeAuthors: options.includeAuthors,
    includeTranslations: options.includeTranslations,
    loadFullFileObjects: options.loadFullFileObjects,
    status: status as RelationStatus
  });

  return item as CollectionsSingleResult<T>;
}

/**
 * A page of collection items. For a localized collection each item is its
 * translation in the requested locale; with `fallback: 'default'` (the
 * settings' default) items without one show in the default locale, marked
 * `isFallback` + `requestedLocale`, rather than dropping out.
 */
async function handleMultipleCollectionItems<T extends CollectionTypes = CollectionTypes>(
  collectionSlug: string,
  options: {
    parentId?: string;
    siblingOf?: string;
    excludeCurrent: boolean;
    status: string;
    includeBlocks: boolean | 'grouped';
    includeBreadcrumbs: boolean;
    includeAuthors: boolean;
    includeTranslations: boolean;
    loadFullFileObjects: boolean;
    orderBy: string;
    order: 'asc' | 'desc';
    groupBy?: string;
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
): Promise<CollectionsMultipleResult<T>> {
  const {
    parentId,
    siblingOf,
    excludeCurrent,
    status,
    orderBy,
    order,
    groupBy,
    limit,
    offset,
    baseUrl,
    currentPage,
    whereRelated,
    locale,
    fallback
  } = options;

  const source = listSource('collection', collectionSlug, {
    locale,
    status,
    missing: fallback === 'strict' ? 'strict' : fallback === 'default' ? 'fallback' : undefined
  });
  if (!source) return { items: [], total: 0, hasMore: false };
  const { main, column } = source;
  const conditions: SQL[] = [...source.where];

  // Relationship filtering: the junction's owners are translations when localized
  let relationOrdering: SQL | null = null;
  if (whereRelated) {
    const resolved = await resolveRelationFilter({
      ownerType: 'collection',
      ownerSlug: collectionSlug,
      relationField: whereRelated.field,
      targetValues: whereRelated.value,
      recursive: whereRelated.recursive || false,
      resolveDescendants: getAllDescendantItems
    });
    conditions.push(
      resolved.ownerIds.length > 0 ? inArray(source.ownerId, resolved.ownerIds) : sql`1 = 0`
    );

    // `orderBy: 'relation'` orders by the position the *target* gave each item
    // (`inverse_sort`), in SQL so it survives pagination. `MIN` because
    // `recursive` can match an item through several targets.
    if (orderBy === 'relation' && resolved.targetIds.length > 0) {
      relationOrdering = sql`(
        SELECT MIN(${sql.identifier('rj')}.inverse_sort)
        FROM ${sql.identifier(resolved.junctionTable)} AS ${sql.identifier('rj')}
        WHERE ${sql.identifier('rj')}.${sql.identifier(resolved.ownerKey)} = ${source.ownerId}
          AND ${sql.identifier('rj')}.target_id IN (${sql.join(
            resolved.targetIds.map((id) => sql`${id}`),
            sql`, `
          )})
      )`;
    }
  }

  const parentColumn = column('parent_id');
  if (parentId && parentColumn) conditions.push(eq(parentColumn, parentId));

  if (siblingOf) {
    const sibling = await resolveItem(
      'collection',
      collectionSlug,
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
  const orderFn = order === 'desc' ? desc : asc;
  const orderColumn = orderBy && orderBy !== 'relation' ? column(orderBy) : null;

  let query = source
    .from({ id: main.id, ownerId: source.ownerId, isFallback: source.isFallback })
    .where(where);
  if (relationOrdering) {
    query = query.orderBy(orderFn(relationOrdering), asc(column('sort') ?? main.id));
  } else if (orderColumn) {
    query = query.orderBy(orderFn(orderColumn));
  }
  if (limit) query = query.limit(limit).offset(offset);

  const [countResult, listed] = await Promise.all([
    source.from({ count: count() }).where(where),
    query
  ]);
  const total = Number(countResult[0]?.count ?? 0);
  const items = await hydrate('collection', collectionSlug, listed, source.locale);

  for (const item of items as any[]) {
    item.created_at = parseDate(item.created_at);
    item.updated_at = parseDate(item.updated_at);
  }

  const enrichedItems = await Promise.all(
    items.map((item: any) =>
      enrichCollectionItem(item, collectionSlug, {
        includeBlocks: options.includeBlocks,
        includeBreadcrumbs: options.includeBreadcrumbs,
        includeAuthors: options.includeAuthors,
        includeTranslations: options.includeTranslations,
        loadFullFileObjects: options.loadFullFileObjects,
        status: status as RelationStatus
      })
    )
  );

  const pageItems = enrichedItems as unknown as CollectionsMultipleResult['items'];
  const result: CollectionsMultipleResult = {
    items: pageItems,
    total,
    hasMore: limit ? offset + listed.length < total : false
  };

  if (limit && baseUrl) {
    const page = currentPage || Math.floor(offset / limit) + 1;
    const totalPages = Math.ceil(total / limit);
    result.pagination = {
      page,
      pageSize: limit,
      totalItems: total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1
    } as Pagination;
  }

  if (groupBy) result.grouped = groupItemsByField(pageItems, groupBy);

  return result as CollectionsMultipleResult<T>;
}

/**
 * Per-item translations enrichment. One row per (item × locale) in
 * `<collection>_locales`. Cheap single query keyed on the indexed FK.
 * Always returns empty for non-localized collections.
 */
async function loadCollectionTranslations(
  itemId: string,
  collectionSlug: string
): Promise<
  Array<{
    locale: string;
    slug: string | null;
    status: string | null;
    updated_at: Date | string | null;
  }>
> {
  if (!isLocalizedCollection(collectionSlug)) return [];
  const localesTable = (schema as any)[`collection_${collectionSlug}_locales`];
  if (!localesTable) return [];
  try {
    const rows = await db
      .select({
        locale: localesTable.locale,
        slug: localesTable.slug,
        status: localesTable.status,
        updated_at: localesTable.updated_at
      })
      .from(localesTable)
      .where(eq(localesTable[`${collectionSlug}_id`], itemId));
    return rows as Array<{
      locale: string;
      slug: string | null;
      status: string | null;
      updated_at: Date | string | null;
    }>;
  } catch {
    return [];
  }
}

/**
 * Enrich a single collection item with blocks, breadcrumbs, authors, etc.
 */
const warnedGrouped = new Set<string>();

/**
 * In development, says once per collection when a flat block list comes from
 * an item whose blocks sit in groups: the page renders without them as rows,
 * which is easy to miss. `includeBlocks: 'grouped'` returns the tree.
 */
function warnIfGrouped(collectionSlug: string, blocks: unknown) {
  if (warnedGrouped.has(collectionSlug) || !Array.isArray(blocks)) return;
  if (!blocks.some((block) => (block as { group_id?: unknown })?.group_id)) return;
  warnedGrouped.add(collectionSlug);
  log.warn(
    `getCollections('${collectionSlug}'): includeBlocks: true returns blocks flat, but this item groups them. Use includeBlocks: 'grouped' to get the groups.`
  );
}

async function enrichCollectionItem(
  item: any,
  collectionSlug: string,
  options: {
    includeBlocks: boolean | 'grouped';
    includeBreadcrumbs: boolean;
    includeAuthors: boolean;
    includeTranslations?: boolean;
    loadFullFileObjects?: boolean;
    status?: RelationStatus;
  }
): Promise<CollectionItem> {
  const {
    includeBlocks,
    includeBreadcrumbs,
    includeAuthors,
    includeTranslations = false,
    loadFullFileObjects = false,
    status = 'published'
  } = options;

  const enrichedItem = { ...item } as CollectionItem;

  // Populate collection item fields (files, arrays, relations)
  try {
    const collectionDef = await getCollectionType(collectionSlug);
    const collectionSchema = collectionDef ? collectionDef.fields || {} : {};
    if (Object.keys(collectionSchema).length > 0) {
      await loadCollectionFields(
        enrichedItem,
        collectionSlug,
        collectionSchema,
        loadFullFileObjects,
        status
      );
    }
  } catch (err) {
    console.warn(
      `Failed to load content data for collection '${collectionSlug}' item '${item.id}'`,
      err
    );
  }

  // Load blocks if requested. For localized collections the block junction's
  // `collection_id` references the `_locales` row id (Phase 1b generator),
  // so pass `_localeId` when present and fall through to the main id otherwise.
  if (includeBlocks) {
    const blockParentId = (enrichedItem as any)._localeId ?? enrichedItem.id;
    // `includeBlocks: 'grouped'` returns the block-grouping tree (blocks + group
    // nodes with `.blocks` children) on `.blocks`; `true` keeps the flat list.
    enrichedItem.blocks =
      includeBlocks === 'grouped'
        ? await loadGroupedBlocksForCollection(blockParentId, { status, loadFullFileObjects })
        : await loadBlocksForCollection(blockParentId, { status, loadFullFileObjects });
    if (dev && includeBlocks === true) warnIfGrouped(collectionSlug, enrichedItem.blocks);
  }

  // Populate user references if requested
  if (includeAuthors) {
    if (enrichedItem.author && typeof enrichedItem.author === 'string') {
      const populatedAuthor = await getPopulatedAuthor(enrichedItem.author);
      if (populatedAuthor) {
        enrichedItem.author = populatedAuthor;
      }
    }
    if (enrichedItem.last_modified_by && typeof enrichedItem.last_modified_by === 'string') {
      const populatedUser = await getPopulatedAuthor(enrichedItem.last_modified_by);
      if (populatedUser) {
        enrichedItem.last_modified_by = populatedUser;
      }
    }
  }

  // Add URL property and breadcrumbs with hierarchical path
  const { url, breadcrumbs } = await generateItemUrlAndBreadcrumbs(
    collectionSlug,
    enrichedItem,
    includeBreadcrumbs
  );
  enrichedItem.url = url;
  if (includeBreadcrumbs) {
    enrichedItem.breadcrumbs = breadcrumbs;
  }

  if (includeTranslations) {
    (enrichedItem as any).translations = await loadCollectionTranslations(
      enrichedItem.id,
      collectionSlug
    );
  }

  await attachEditRefs('collection', collectionSlug, enrichedItem);

  return enrichedItem;
}

/**
 * Get populated author object by user ID
 */
async function getPopulatedAuthor(
  userId: string
): Promise<{ id: string; name: string | null; email: string | null } | undefined> {
  try {
    const user = await db
      .select({ name: schema.users.name, email: schema.users.email })
      .from(schema.users)
      .where(eq(schema.users.id, userId))
      .limit(1);

    return user[0] ? { id: userId, name: user[0].name, email: user[0].email } : undefined;
  } catch (err) {
    console.error(`Failed to get author details for user '${userId}':`, err);
    return undefined;
  }
}

/**
 * Generate hierarchical URL and breadcrumbs for an item based on its parent structure
 */
async function generateItemUrlAndBreadcrumbs(
  collectionSlug: string,
  item: CollectionItem,
  includeBreadcrumbs: boolean = false
): Promise<{ url: string; breadcrumbs?: BreadcrumbItem[] }> {
  try {
    // Get collection definition from database to check for basePath
    const collectionDef = await getCollectionType(collectionSlug);
    const basePath = collectionDef?.options?.basePath || '';

    // If no parent, return slug with basePath
    if (!item.parent_id) {
      return {
        url: `${basePath}${item.slug}`,
        breadcrumbs: includeBreadcrumbs ? [] : undefined
      };
    }

    // The live parent, in the item's language (falling back like the item did)
    const resolvedParent = await resolveItem(
      'collection',
      collectionSlug,
      { id: String(item.parent_id) },
      { locale: (item as any).locale, missing: 'fallback', status: 'all' }
    );
    if (!resolvedParent) {
      return {
        url: `${basePath}${item.slug}`,
        breadcrumbs: includeBreadcrumbs ? [] : undefined
      };
    }

    const parent = resolvedParent.row as unknown as CollectionItem;

    // Recursively get parent data
    const parentData = await generateItemUrlAndBreadcrumbs(
      collectionSlug,
      parent,
      includeBreadcrumbs
    );

    const url = `${parentData.url}/${item.slug}`;
    let breadcrumbs: BreadcrumbItem[] | undefined;

    if (includeBreadcrumbs) {
      breadcrumbs = [
        ...(parentData.breadcrumbs || []),
        {
          label: parent.title,
          url: parentData.url,
          isActive: false,
          isCurrent: false
        }
      ];
    }

    return { url, breadcrumbs };
  } catch (err) {
    console.error(`Failed to generate URL/breadcrumbs for item '${item.id}':`, err);
    // Get collection definition from database for basePath even in error case
    const collectionDef = await getCollectionType(collectionSlug);
    const basePath = collectionDef?.options?.basePath || '';
    return {
      url: `${basePath}${item.slug}`,
      breadcrumbs: includeBreadcrumbs ? [] : undefined
    };
  }
}

/**
 * Get all descendant items recursively for any global or collection type.
 *
 * `targetKind` is passed rather than probed. Probing by try/catch does not work
 * here: `getGlobals` on an unknown slug warns and returns `null` instead of
 * throwing, so a collection target used to take the global branch, come back
 * empty, and bail before the collection lookup was ever reached.
 */
export async function getAllDescendantItems(
  parentSlug: string,
  targetType: string,
  targetKind: 'global' | 'collection',
  /**
   * Defaults to published, which is right for the public `whereRelated` path.
   * The admin passes `'all'`: an editor filtering a list by a draft category
   * would otherwise resolve to no descendants and see an empty list, with
   * nothing on screen explaining why.
   */
  status: 'published' | 'draft' | 'all' = 'published'
): Promise<string[]> {
  const allSlugs = new Set<string>();
  const isGlobal = targetKind === 'global';

  // Checked synchronously on entry, so two siblings resolving in parallel can
  // never both start on the same node. The `allSlugs` check below cannot do
  // this job on its own: it runs after an await, leaving a window open.
  const started = new Set<string>();

  async function getChildren(slug: string) {
    if (started.has(slug)) return;
    started.add(slug);

    // `withRelations: false` explicitly, because it defaults to true. This walk
    // reads `slug`, `id` and `parent_id` only, so loading every related item
    // for every category visited was pure waste.
    const itemResult = isGlobal
      ? await getGlobals(targetType, { itemSlug: slug, withRelations: false, status })
      : await getCollections(targetType, { itemSlug: slug, status });

    if (!itemResult) {
      console.warn(`Could not find item with slug '${slug}' in ${targetKind} '${targetType}'`);
      return;
    }

    const item = itemResult as any;
    if (typeof item.slug !== 'string') return;

    // Doubles as the cycle guard: a parent_id loop would otherwise recurse forever.
    if (allSlugs.has(item.slug)) return;
    allSlugs.add(item.slug);

    const childrenResult = isGlobal
      ? await getGlobals(targetType, { parentId: item.id, withRelations: false, status })
      : await getCollections(targetType, { parentId: item.id, status });

    if (childrenResult && 'items' in childrenResult && childrenResult.items) {
      // Siblings are independent, so they resolve together rather than each
      // waiting on the one before it. Depth still serialises, which is correct.
      await Promise.all(
        childrenResult.items
          .filter((child: any) => typeof child?.slug === 'string')
          .map((child: any) => getChildren(child.slug))
      );
    }
  }

  await getChildren(parentSlug);
  return Array.from(allSlugs);
}

/**
 * Utility to get all available collection types
 *
 * @example
 * ```typescript
 * const collectionTypes = await getAvailableCollectionTypes();
 * // Returns: ['posts', 'pages', 'products', ...]
 * ```
 */
export async function getAvailableCollectionTypes(): Promise<string[]> {
  const collectionTypes = await db.query.collectionTypes.findMany();
  return collectionTypes.map((ct: any) => ct.slug);
}

/**
 * Utility to check if a collection type exists
 *
 * @example
 * ```typescript
 * if (await collectionTypeExists('posts')) {
 *   // Collection type is available
 * }
 * ```
 */
export async function collectionTypeExists(collectionType: string): Promise<boolean> {
  const availableTypes = await getAvailableCollectionTypes();
  return availableTypes.includes(collectionType);
}
