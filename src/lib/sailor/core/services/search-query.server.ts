// Matching against the search index, shared by the site's `search()`, the
// admin omnibar and the MCP `search` tool. Each narrows and shapes the matches
// its own way; this only finds them.

import { db } from '../db/index.server';
import { sql, and, or, eq, desc, inArray, type SQL } from 'drizzle-orm';
import * as schema from '$sailor/generated/schema';
import { ensureFtsReady } from './search-index.server';
import { timestampToDate } from '../utils/date';

export interface SearchScope {
  collections?: string[];
  globals?: string[];
}

export interface SearchMatchOptions {
  /**
   * Collection items in this status (or with none); globals match in any.
   * Required so a site-facing caller can't match drafts by leaving it out:
   * pass `all` to match every status.
   */
  status: string;
  scope?: SearchScope;
  /** Rows in this locale, plus rows of entities that aren't localized. Unset matches every locale. */
  locale?: string;
}

/** One `search_index` row that matched: an item in one locale. */
export interface SearchMatch {
  entity_type: 'collection' | 'global';
  entity_name: string;
  entity_id: string;
  locale: string | null;
  title: string | null;
  searchable_text: string;
  status: string | null;
  updated_at: Date;
}

/**
 * Every index row matching `query`, best first: full-text ranked with BM25
 * when FTS5 is available, else (or when it finds nothing, since it misses
 * typos and some substrings) a LIKE scan with title matches first.
 */
export async function findSearchMatches(
  query: string,
  options: SearchMatchOptions
): Promise<SearchMatch[]> {
  const trimmed = query.trim();
  const table = (schema as any).searchIndex;
  if (!trimmed || !table) return [];

  const ftsQuery = (await ensureFtsReady()) ? toFtsQuery(trimmed) : '';
  if (ftsQuery) {
    try {
      const matches = await fetchFtsMatches(ftsQuery, options);
      if (matches.length > 0) return matches;
    } catch (err) {
      console.error('search: FTS query failed', err);
    }
  }
  try {
    return await fetchLikeMatches(table, trimmed, options);
  } catch (err) {
    console.error('search: LIKE query failed', err);
    return [];
  }
}

/** The first match of each item, so an item matching in several locales appears once. */
export function uniqueItems(matches: SearchMatch[]): SearchMatch[] {
  const seen = new Set<string>();
  return matches.filter((m) => {
    const key = `${m.entity_type}:${m.entity_name}:${m.entity_id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Drop LIKE wildcards from user input. */
export function escapeLike(str: string): string {
  return str.replace(/[%_]/g, '');
}

/**
 * Translate user input into an FTS5 query string. Strips FTS5 special
 * characters. Trigram tokenizer handles substrings natively, so no
 * trailing-prefix hack is needed. Empty return = "no searchable tokens",
 * caller should bypass FTS.
 */
function toFtsQuery(input: string): string {
  return input
    .split(/\s+/)
    .map((t) => t.replace(/["*()]/g, ''))
    .filter(Boolean)
    .join(' ');
}

/**
 * FTS5 query path. Joins `search_index_fts` with `search_index`, ranks results
 * via BM25 with the title column weighted ~5× higher than searchable_text,
 * then falls back to `updated_at` as tiebreaker.
 *
 * BM25 returns negative numbers where more-negative = better match, so we
 * ORDER BY rank ASC.
 */
async function fetchFtsMatches(
  ftsQuery: string,
  { status, scope, locale }: SearchMatchOptions
): Promise<SearchMatch[]> {
  const filters: SQL[] = [sql`search_index_fts MATCH ${ftsQuery}`];
  if (status !== 'all') {
    // Globals bypass status; collections must match (or have NULL status).
    filters.push(sql`(si.entity_type = 'global' OR si.status = ${status} OR si.status IS NULL)`);
  }
  const scopeFilter = buildScopeFilter(
    scope,
    (type, names) =>
      sql`(si.entity_type = ${type} AND si.entity_name IN (${sql.join(
        names.map((n) => sql`${n}`),
        sql`, `
      )}))`
  );
  if (scopeFilter) filters.push(scopeFilter);
  // Locale-scoped reads: include the matching locale's rows AND any row with
  // locale IS NULL (non-localized entities — globals, non-localized collections).
  if (locale) filters.push(sql`(si.locale = ${locale} OR si.locale IS NULL)`);

  const rows: any = await db.all(sql`
    SELECT
      si.entity_type AS entity_type,
      si.entity_name AS entity_name,
      si.entity_id AS entity_id,
      si.locale AS locale,
      si.title AS title,
      si.searchable_text AS searchable_text,
      si.status AS status,
      si.updated_at AS updated_at,
      bm25(search_index_fts, 5.0, 1.0) AS rank
    FROM search_index si
    JOIN search_index_fts ON
      search_index_fts.entity_type = si.entity_type
      AND search_index_fts.entity_name = si.entity_name
      AND search_index_fts.entity_id = si.entity_id
      AND (
        search_index_fts.locale = si.locale
        OR (search_index_fts.locale IS NULL AND si.locale IS NULL)
      )
    WHERE ${sql.join(filters, sql` AND `)}
    ORDER BY rank ASC, si.updated_at DESC
  `);
  return rows.map(normalizeMatchRow);
}

/**
 * LIKE fallback path. No relevance score available, so we approximate:
 * title matches rank above content-only matches, then `updated_at` tiebreaker.
 */
async function fetchLikeMatches(
  table: any,
  query: string,
  { status, scope, locale }: SearchMatchOptions
): Promise<SearchMatch[]> {
  const pattern = `%${escapeLike(query.toLowerCase())}%`;
  const conditions: SQL[] = [
    or(
      sql`lower(${table.title}) like ${pattern}`,
      sql`lower(${table.searchable_text}) like ${pattern}`
    ) as SQL
  ];
  if (status !== 'all') {
    conditions.push(
      or(
        eq(table.entity_type, 'global'),
        eq(table.status, status),
        sql`${table.status} is null`
      ) as SQL
    );
  }
  const scopeFilter = buildScopeFilter(
    scope,
    (type, names) => and(eq(table.entity_type, type), inArray(table.entity_name, names)) as SQL
  );
  if (scopeFilter) conditions.push(scopeFilter);
  if (locale) {
    conditions.push(or(eq(table.locale, locale), sql`${table.locale} is null`) as SQL);
  }

  const rows = await db
    .select({
      entity_type: table.entity_type,
      entity_name: table.entity_name,
      entity_id: table.entity_id,
      locale: table.locale,
      title: table.title,
      searchable_text: table.searchable_text,
      status: table.status,
      updated_at: table.updated_at
    })
    .from(table)
    .where(and(...conditions))
    .orderBy(
      sql`CASE WHEN lower(${table.title}) like ${pattern} THEN 0 ELSE 1 END`,
      desc(table.updated_at)
    );
  return rows.map(normalizeMatchRow);
}

/** Either kind's names, OR-ed; `branch` writes one kind's condition. */
function buildScopeFilter(
  scope: SearchScope | undefined,
  branch: (type: 'collection' | 'global', names: string[]) => SQL
): SQL | null {
  const branches: SQL[] = [];
  if (scope?.collections?.length) branches.push(branch('collection', scope.collections));
  if (scope?.globals?.length) branches.push(branch('global', scope.globals));
  if (branches.length === 0) return null;
  return branches.length > 1 ? sql`(${sql.join(branches, sql` OR `)})` : branches[0];
}

function normalizeMatchRow(r: any): SearchMatch {
  return {
    entity_type: r.entity_type,
    entity_name: r.entity_name,
    entity_id: r.entity_id,
    locale: r.locale ?? null,
    title: r.title ?? null,
    searchable_text: r.searchable_text ?? '',
    status: r.status ?? null,
    // The FTS path is raw SQL and yields seconds; the LIKE path goes through
    // Drizzle and yields a Date. Both land here, so both are normalised here.
    updated_at: timestampToDate(r.updated_at) ?? new Date(0)
  };
}
