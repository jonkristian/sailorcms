import { getCollections } from './collections';
import { getGlobals } from './globals';
import { getContentSettings, buildLocaleHref } from '../../core/settings/i18n';
import { findSearchMatches, type SearchScope } from 'sailorcms/core/services/search-query.server';
import { collectionDefinitions } from '$sailor/templates/collections';
import { globalDefinitions } from '$sailor/templates/globals';
import type { FieldDefinition, Pagination } from 'sailorcms/core/types';

type User = {
  id: string;
  email: string;
  name: string;
  role: string;
  image?: string | null;
};

export type { SearchScope };

export interface SearchOptions {
  scope?: SearchScope;
  limit?: number; // Default: 20
  offset?: number; // Default: 0
  status?: 'published' | 'draft' | 'all'; // Applied to both collections and globals. Default: 'published'
  user?: User | null;

  /**
   * BCP-47 locale to scope search results to. When set, matches rows where
   * `locale = <locale>` OR `locale IS NULL` (the latter covers non-localized
   * entities — those still surface regardless of the requested locale).
   * Hit hydration passes this locale to `getCollections` so the returned item
   * is the right translation.
   *
   * Default: undefined (no filter — returns every locale's row, which can
   * produce per-locale duplicates of the same item; pass a locale on
   * multilingual sites to dedupe naturally).
   */
  locale?: string;

  // Pagination URL generation (same shape as getCollections).
  // Populate `pagination` in the result when both `limit` and `baseUrl` are provided.
  baseUrl?: string;
  currentPage?: number;
  /**
   * Sugar over `baseUrl` for localized search routes. Pass `'/search'` and
   * pagination URLs get the locale-correct prefix applied via `urlStrategy`.
   * Same semantics as `CollectionsOptions.routePattern`. Explicit `baseUrl`
   * always wins; no-op when i18n isn't configured.
   */
  routePattern?: string;
}

export interface SearchResultItem {
  entityType: 'collection' | 'global';
  entityName: string;
  item: any;
  matchedFields: string[];
  snippet?: string;
}

export interface SearchResult {
  items: SearchResultItem[];
  total: number;
  totalByEntity: Record<string, number>;
  hasMore: boolean;
  pagination?: Pagination;
}

/**
 * Frontend site search. Queries the `search_index` table (maintained by
 * SearchIndexService on save hooks). The index contains every entity that
 * hasn't explicitly opted out via `options.searchable: false`; this function
 * narrows results to entities the template marks `options.searchable: true`,
 * so consumer sites only see content the developer has opted in publicly.
 *
 * Admin search lives in a separate path and skips this filter.
 *
 * @example
 * ```typescript
 * const results = await search('hello', { user: locals.user });
 *
 * const results = await search('hello', {
 *   scope: { collections: ['posts'], globals: ['faq'] },
 *   limit: 10,
 *   user: locals.user
 * });
 * ```
 */
export async function search(query: string, options: SearchOptions = {}): Promise<SearchResult> {
  const trimmed = query?.trim();
  if (!trimmed) {
    return { items: [], total: 0, totalByEntity: {}, hasMore: false };
  }

  const {
    scope,
    limit = 20,
    offset = 0,
    status = 'published',
    user,
    locale,
    baseUrl,
    currentPage,
    routePattern
  } = options;

  // routePattern → baseUrl derivation, same shape as getCollections.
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
  // The index holds every entity that hasn't opted out; site search narrows
  // it to those whose template sets `options.searchable: true`.
  const publicScope = searchableScope(scope);
  if (!publicScope) return { items: [], total: 0, totalByEntity: {}, hasMore: false };
  const matches = await findSearchMatches(trimmed, { status, scope: publicScope, locale });

  const total = matches.length;
  const totalByEntity: Record<string, number> = {};
  for (const m of matches) {
    totalByEntity[m.entity_name] = (totalByEntity[m.entity_name] ?? 0) + 1;
  }

  const page = matches.slice(offset, offset + limit);

  const items: SearchResultItem[] = [];
  for (const m of page) {
    // Hydrate via the read API so consumers get the same enriched item shape
    // as `getCollections`/`getGlobals`. For localized collections, pass the
    // matched locale so the right translation comes back (matches `m.locale`
    // — could be the requested locale or a non-localized item's null).
    const hydrated =
      m.entity_type === 'collection'
        ? await getCollections(m.entity_name, {
            itemId: m.entity_id,
            status,
            user,
            ...(m.locale ? { locale: m.locale } : {})
          })
        : await getGlobals(m.entity_name, { itemId: m.entity_id, status, user });
    if (!hydrated) continue;
    items.push({
      entityType: m.entity_type,
      entityName: m.entity_name,
      item: hydrated,
      matchedFields: findMatchedFields(m, trimmed),
      snippet: buildSnippetFromItem(m.entity_type, m.entity_name, hydrated, trimmed)
    });
  }

  const result: SearchResult = {
    items,
    total,
    totalByEntity,
    hasMore: offset + page.length < total
  };

  if (limit && resolvedBaseUrl) {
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

  return result;
}

// --- internals ---

/**
 * The entities site search may return: those opted in with
 * `options.searchable: true`, narrowed to `scope` when given. Null when none.
 */
function searchableScope(scope: SearchScope | undefined): SearchScope | null {
  const pick = (definitions: Record<string, unknown>, wanted: string[] | undefined) =>
    Object.entries(definitions)
      .filter(([, def]) => (def as any)?.options?.searchable === true)
      .map(([name]) => name)
      .filter((name) => !wanted || wanted.includes(name));
  const narrowed = !!(scope?.collections?.length || scope?.globals?.length);
  const collections = pick(
    collectionDefinitions,
    narrowed ? (scope?.collections ?? []) : undefined
  );
  const globals = pick(globalDefinitions, narrowed ? (scope?.globals ?? []) : undefined);
  if (collections.length === 0 && globals.length === 0) return null;
  return { collections, globals };
}

/**
 * Build a snippet from the hydrated entity's own text fields, not from the
 * indexed searchable_text blob. Walks the template's text-typed fields in
 * declaration order; prefers one that contains the query, falls back to the
 * first non-empty field. Strips HTML and TipTap JSON.
 */
const TEXT_TYPES = new Set(['string', 'text', 'textarea', 'wysiwyg', 'email', 'link']);

function buildSnippetFromItem(
  entityType: 'collection' | 'global',
  entityName: string,
  item: any,
  query: string,
  windowSize = 160
): string {
  const registry = (
    entityType === 'collection' ? collectionDefinitions : globalDefinitions
  ) as Record<string, any>;
  const def = registry[entityName];
  const fieldNames: string[] = [];
  if (def?.fields) {
    for (const [name, f] of Object.entries(def.fields)) {
      const type = (f as FieldDefinition).type;
      // Exclude title — it's already shown as the result header.
      if (name === 'title' || name === 'slug') continue;
      if (!type || TEXT_TYPES.has(type)) fieldNames.push(name);
    }
  }

  let firstNonEmpty = '';
  for (const name of fieldNames) {
    const text = stripToPlainText(item[name]);
    if (!text) continue;
    if (!firstNonEmpty) firstNonEmpty = text;
    if (text.toLowerCase().includes(query.toLowerCase())) {
      return windowAroundMatch(text, query, windowSize);
    }
  }
  if (firstNonEmpty) {
    return firstNonEmpty.length > windowSize
      ? firstNonEmpty.slice(0, windowSize).trim() + '…'
      : firstNonEmpty;
  }
  return '';
}

function stripToPlainText(source: any): string {
  if (!source || typeof source !== 'string') return '';
  let text = source;
  const trimmed = text.trim();
  if (trimmed.startsWith('{') && trimmed.includes('"type"')) {
    try {
      text = extractTipTapText(JSON.parse(trimmed));
    } catch {
      // fall through to HTML strip
    }
  }
  return text
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTipTapText(node: any): string {
  if (!node) return '';
  if (typeof node.text === 'string') return node.text;
  if (Array.isArray(node.content)) {
    return node.content.map(extractTipTapText).filter(Boolean).join(' ');
  }
  return '';
}

function windowAroundMatch(text: string, query: string, windowSize: number): string {
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) {
    return text.length > windowSize ? text.slice(0, windowSize).trim() + '…' : text;
  }
  const half = Math.floor(windowSize / 2);
  const start = Math.max(0, idx - half);
  const end = Math.min(text.length, start + windowSize);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return prefix + text.slice(start, end).trim() + suffix;
}

function findMatchedFields(
  row: { title: string | null; searchable_text: string },
  query: string
): string[] {
  const q = query.toLowerCase();
  const matched: string[] = [];
  if (row.title && row.title.toLowerCase().includes(q)) matched.push('title');
  if (row.searchable_text && row.searchable_text.toLowerCase().includes(q)) {
    matched.push('content');
  }
  return matched;
}
